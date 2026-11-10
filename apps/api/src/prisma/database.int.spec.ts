import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDeliverable,
  createFinding,
  createPosition,
  createReport,
  createUser,
} from '../test-support/factories.js';
import { createTestDatabase, type TestDatabase } from '../test-support/db.js';

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);

afterAll(async () => {
  await db.drop();
});

interface Verification {
  valid: boolean;
  checked: bigint;
  broken_id: bigint | null;
}

async function verifyChain(): Promise<Verification> {
  const rows = await db.prisma.$queryRaw<Verification[]>`SELECT * FROM audit_logs_verify()`;
  const row = rows[0];
  if (!row) throw new Error('audit_logs_verify() no devolvió filas');
  return row;
}

describe('bitácora: cadena de hashes (08 §7)', () => {
  it('encadena cada fila con la anterior y la verificación es correcta', async () => {
    const first = await db.prisma.auditLog.create({
      data: { action: 'config.updated', entity: 'organization' },
    });
    const second = await db.prisma.auditLog.create({
      data: {
        action: 'report.issued',
        entity: 'audit_reports',
        entityId: 'X',
        after: { status: 'issued' },
      },
    });
    expect(first.prevHash).toBe('0'.repeat(64));
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(second.prevHash).toBe(first.hash);
    expect(await verifyChain()).toMatchObject({ valid: true, broken_id: null });
  });

  it('ignora el hash enviado por la aplicación', async () => {
    const row = await db.prisma.auditLog.create({
      data: { action: 'user.disabled', prevHash: 'a'.repeat(64), hash: 'b'.repeat(64) },
    });
    expect(row.hash).not.toBe('b'.repeat(64));
    expect(await verifyChain()).toMatchObject({ valid: true });
  });

  it('mantiene una única cadena con inserciones concurrentes', async () => {
    const before = (await verifyChain()).checked;
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        db.prisma.auditLog.create({ data: { action: `test.concurrent.${i}` } }),
      ),
    );
    const after = await verifyChain();
    expect(after.valid).toBe(true);
    expect(after.checked - before).toBe(20n);
  });

  it('detecta una manipulación hecha con permisos de administrador', async () => {
    const victim = await db.prisma.auditLog.create({ data: { action: 'login.ok' } });
    await db.prisma.$executeRawUnsafe('ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_ro');
    try {
      await db.prisma
        .$executeRaw`UPDATE audit_logs SET action = 'login.failed' WHERE id = ${victim.id}`;
    } finally {
      await db.prisma.$executeRawUnsafe('ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_ro');
    }
    const result = await verifyChain();
    expect(result.valid).toBe(false);
    expect(result.broken_id).toBe(victim.id);
  });
});

describe('tablas de solo inserción (CA-S.4)', () => {
  it('audit_logs rechaza UPDATE, DELETE y TRUNCATE', async () => {
    const row = await db.prisma.auditLog.create({ data: { action: 'test.ro' } });
    await expect(
      db.prisma.$executeRaw`UPDATE audit_logs SET action = 'x' WHERE id = ${row.id}`,
    ).rejects.toThrow(/append-only/);
    await expect(
      db.prisma.$executeRaw`DELETE FROM audit_logs WHERE id = ${row.id}`,
    ).rejects.toThrow(/append-only/);
    await expect(db.prisma.$executeRawUnsafe('TRUNCATE audit_logs')).rejects.toThrow(/append-only/);
  });

  it('plan_changes, finding_events y evidence_access_logs rechazan UPDATE y DELETE', async () => {
    const plan = await db.prisma.auditPlan.create({ data: { year: 2030 } });
    const change = await db.prisma.planChange.create({
      data: {
        planId: plan.id,
        actorName: 'Jefatura',
        actorRole: 'chief_auditor',
        action: 'approved',
        object: 'plan',
      },
    });
    const finding = await createFinding(db.prisma);
    const event = await db.prisma.findingEvent.create({
      data: { findingId: finding.id, actorName: 'Auditor', type: 'created' },
    });
    const user = await createUser(db.prisma);
    const access = await db.prisma.evidenceAccessLog.create({
      data: { evidenceId: finding.id, userId: user.id },
    });

    for (const [table, id] of [
      ['plan_changes', change.id],
      ['finding_events', event.id],
      ['evidence_access_logs', access.id],
    ] as const) {
      await expect(
        db.prisma.$executeRawUnsafe(`UPDATE ${table} SET id = id WHERE id::text = $1`, String(id)),
      ).rejects.toThrow(/append-only/);
      await expect(
        db.prisma.$executeRawUnsafe(`DELETE FROM ${table} WHERE id::text = $1`, String(id)),
      ).rejects.toThrow(/append-only/);
    }
  });
});

describe('restricciones de datos', () => {
  it('SoD-1: no permite dos usuarios activos con el mismo nombre completo', async () => {
    await createUser(db.prisma, { fullName: 'Carolina Ríos' });
    await expect(createUser(db.prisma, { fullName: 'carolina ríos' })).rejects.toThrow();
    const inactive = await createUser(db.prisma, { fullName: 'Otra Persona' });
    await db.prisma.user.update({ where: { id: inactive.id }, data: { active: false } });
    await expect(createUser(db.prisma, { fullName: 'Otra Persona' })).resolves.toBeDefined();
  });

  it('el usuario es único sin distinguir mayúsculas', async () => {
    await db.prisma.user.create({ data: { username: 'amolina', fullName: 'A Molina' } });
    await expect(
      db.prisma.user.create({ data: { username: 'AMolina', fullName: 'Otra M' } }),
    ).rejects.toThrow();
  });

  it('un cargo solo puede tener un titular vigente', async () => {
    const position = await createPosition(db.prisma);
    const base = { positionId: position.id, holderName: 'Titular', holderEmail: 't@example.test' };
    await db.prisma.positionHolder.create({ data: { ...base, fromDate: new Date('2026-01-01') } });
    await expect(
      db.prisma.positionHolder.create({ data: { ...base, fromDate: new Date('2026-06-01') } }),
    ).rejects.toThrow();
  });

  it('rechaza estados fuera del enum y progreso fuera de 0..100', async () => {
    const finding = await createFinding(db.prisma);
    await expect(
      db.prisma.finding.update({ where: { id: finding.id }, data: { status: 'inventado' } }),
    ).rejects.toThrow();
    await expect(
      db.prisma.finding.update({ where: { id: finding.id }, data: { progressPct: 120 } }),
    ).rejects.toThrow();
  });

  it('el origen del hallazgo debe coincidir con el del informe', async () => {
    const report = await createReport(db.prisma, { origin: 'INT' });
    await expect(createFinding(db.prisma, { reportId: report.id, origin: 'INF' })).rejects.toThrow(
      /origin/,
    );
    await expect(
      createFinding(db.prisma, { reportId: report.id, origin: 'INT' }),
    ).resolves.toBeDefined();
  });

  it('solo hay un plan de acción vivo y una reprogramación pendiente por hallazgo', async () => {
    const finding = await createFinding(db.prisma);
    const user = await createUser(db.prisma);
    const plan = {
      findingId: finding.id,
      positionKind: 'accept',
      submittedBy: user.id,
    };
    const first = await db.prisma.actionPlan.create({ data: plan });
    await expect(db.prisma.actionPlan.create({ data: plan })).rejects.toThrow();
    await db.prisma.actionPlan.update({ where: { id: first.id }, data: { status: 'returned' } });
    await expect(db.prisma.actionPlan.create({ data: plan })).resolves.toBeDefined();

    const resched = {
      findingId: finding.id,
      fromDate: new Date('2027-01-01'),
      toDate: new Date('2027-03-01'),
      reason: 'Falta de recursos',
      level: 'auditor',
      requestedBy: user.id,
    };
    await db.prisma.reschedule.create({ data: resched });
    await expect(db.prisma.reschedule.create({ data: resched })).rejects.toThrow();
  });

  it('roles personalizados exigen un rol base válido', async () => {
    await expect(
      db.prisma.role.create({ data: { key: 'custom_comite', name: 'Comité' } }),
    ).rejects.toThrow();
    await expect(
      db.prisma.role.create({
        data: { key: 'custom_comite', name: 'Comité', baseRoleKey: 'board' },
      }),
    ).resolves.toBeDefined();
    await expect(
      db.prisma.role.create({ data: { key: 'auditor', name: 'Auditor', baseRoleKey: 'board' } }),
    ).rejects.toThrow();
  });

  it('las actividades solo admiten meses de 1 a 12', async () => {
    const plan = await db.prisma.auditPlan.create({ data: { year: 2031 } });
    const data = { planId: plan.id, code: 'U1', name: 'Crédito', kind: 'risk_based' };
    await expect(
      db.prisma.planActivity.create({ data: { ...data, months: [3, 4, 13] } }),
    ).rejects.toThrow();
    await expect(
      db.prisma.planActivity.create({ data: { ...data, months: [3, 4, 5] } }),
    ).resolves.toBeDefined();
  });
});

describe('borrados prohibidos (04 §4)', () => {
  it('un cargo con hallazgos no se elimina, ni lógicamente', async () => {
    const position = await createPosition(db.prisma);
    await createFinding(db.prisma, { positionId: position.id });
    await expect(
      db.prisma.position.update({ where: { id: position.id }, data: { deletedAt: new Date() } }),
    ).rejects.toThrow(/has findings/);
    await expect(db.prisma.position.delete({ where: { id: position.id } })).rejects.toThrow();
  });

  it('un informe emitido no se elimina, pero uno en borrador sí', async () => {
    const issued = await createReport(db.prisma, { status: 'issued' });
    await expect(
      db.prisma.auditReport.update({ where: { id: issued.id }, data: { deletedAt: new Date() } }),
    ).rejects.toThrow(/cannot be deleted/);
    const draft = await createReport(db.prisma);
    await expect(
      db.prisma.auditReport.update({ where: { id: draft.id }, data: { deletedAt: new Date() } }),
    ).resolves.toBeDefined();
  });

  it('un papel de trabajo con visto bueno no se quita', async () => {
    const report = await createReport(db.prisma);
    const user = await createUser(db.prisma);
    const paper = await db.prisma.workpaper.create({
      data: {
        reportId: report.id,
        name: 'Papel',
        kind: 'sharepoint',
        url: 'https://coac.sharepoint.com/x',
        uploadedBy: user.id,
        reviewedBy: user.id,
        reviewedAt: new Date(),
      },
    });
    await expect(
      db.prisma.workpaper.update({ where: { id: paper.id }, data: { deletedAt: new Date() } }),
    ).rejects.toThrow(/reviewed workpaper/);
  });

  it('una evidencia de un entregable aprobado no se quita; la de uno en preparación sí', async () => {
    const user = await createUser(db.prisma);
    const approvedFinding = await createFinding(db.prisma);
    const approved = await createDeliverable(db.prisma, approvedFinding.id, 'approved');
    const locked = await db.prisma.evidence.create({
      data: {
        deliverableId: approved.id,
        kind: 'sharepoint',
        url: 'https://coac.sharepoint.com/e',
        displayName: 'politica.pdf',
        baseName: 'politica.pdf',
        uploadedBy: user.id,
      },
    });
    await expect(
      db.prisma.evidence.update({ where: { id: locked.id }, data: { deletedAt: new Date() } }),
    ).rejects.toThrow(/approved deliverable/);

    const openFinding = await createFinding(db.prisma);
    const open = await createDeliverable(db.prisma, openFinding.id);
    const removable = await db.prisma.evidence.create({
      data: {
        deliverableId: open.id,
        kind: 'sharepoint',
        url: 'https://coac.sharepoint.com/e2',
        displayName: 'acta.pdf',
        baseName: 'acta.pdf',
        uploadedBy: user.id,
      },
    });
    await expect(
      db.prisma.evidence.update({ where: { id: removable.id }, data: { deletedAt: new Date() } }),
    ).resolves.toBeDefined();
  });

  it('un plan aprobado no se elimina', async () => {
    const plan = await db.prisma.auditPlan.create({ data: { year: 2032, status: 'approved' } });
    await expect(
      db.prisma.auditPlan.update({ where: { id: plan.id }, data: { deletedAt: new Date() } }),
    ).rejects.toThrow(/only be deleted in draft/);
  });
});
