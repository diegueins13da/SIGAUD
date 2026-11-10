import type { PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';

/** Fábricas mínimas para las pruebas. No comparten estado entre pruebas (09 §2). */
const uid = (): string => randomBytes(4).toString('hex');

export async function createUser(prisma: PrismaClient, overrides: { fullName?: string } = {}) {
  const id = uid();
  return prisma.user.create({
    data: { username: `user_${id}`, fullName: overrides.fullName ?? `Persona ${id}` },
  });
}

export async function createPosition(prisma: PrismaClient) {
  return prisma.position.create({ data: { area: `Área ${uid()}`, title: 'Jefatura' } });
}

export async function createReport(
  prisma: PrismaClient,
  overrides: { origin?: 'INF' | 'INT'; status?: string } = {},
) {
  return prisma.auditReport.create({
    data: {
      code: `INF-${uid()}`,
      subject: 'Informe de prueba',
      origin: overrides.origin ?? 'INF',
      status: overrides.status ?? 'draft',
    },
  });
}

export async function createFinding(
  prisma: PrismaClient,
  overrides: { reportId?: string; positionId?: string; origin?: 'INF' | 'INT' } = {},
) {
  const reportId = overrides.reportId ?? (await createReport(prisma)).id;
  const positionId = overrides.positionId ?? (await createPosition(prisma)).id;
  return prisma.finding.create({
    data: {
      code: `H-${uid()}`,
      reportId,
      origin: overrides.origin ?? 'INF',
      title: 'Hallazgo de prueba',
      risk: 'high',
      positionId,
      raisedByName: 'Auditor de prueba',
    },
  });
}

export async function createDeliverable(
  prisma: PrismaClient,
  findingId: string,
  status = 'preparing',
) {
  return prisma.findingDeliverable.create({
    data: { findingId, description: 'Entregable de prueba', status },
  });
}
