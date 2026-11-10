import { describe, expect, it } from 'vitest';
import { BASE_ROLE_KEYS } from './enums.js';
import {
  AUDIT_CONTENT_PERMISSIONS,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  hasPermission,
  rolesWithPermission,
} from './permissions.js';

describe('matriz de permisos (02 §2)', () => {
  it('todo permiso lo tiene al menos un rol y no hay permisos duplicados', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    for (const permission of PERMISSIONS) {
      expect(rolesWithPermission(permission).length, permission).toBeGreaterThan(0);
    }
  });

  it('SoD-2: el Administrador no tiene ningún permiso sobre contenido de auditoría', () => {
    for (const permission of AUDIT_CONTENT_PERMISSIONS) {
      expect(hasPermission('admin', permission), permission).toBe(false);
    }
    expect([...ROLE_PERMISSIONS.admin].sort()).toEqual(['system.manage', 'system_log.view']);
  });

  it('solo la Jefatura aprueba el PAAR, emite informes y certifica accesos', () => {
    for (const permission of [
      'plan.approve',
      'plan.unapprove',
      'report.issue',
      'workpaper.review',
      'access_review.certify',
      'audit_config.manage',
      'evidence.approve_closure',
      'action_plan.approve_out_of_term',
    ] as const) {
      expect(rolesWithPermission(permission), permission).toEqual(['chief_auditor']);
    }
  });

  it('SoD-7: ningún auditor aprueba un riesgo asumido; lo aprueba la Gerencia y lo conoce el Consejo', () => {
    expect(rolesWithPermission('risk_acceptance.approve')).toEqual(['management']);
    expect(rolesWithPermission('risk_acceptance.acknowledge')).toEqual(['board']);
  });

  it('el rol que envía un informe a revisión no es el que lo emite', () => {
    const submitters = rolesWithPermission('report.submit_review');
    const issuers = rolesWithPermission('report.issue');
    expect(submitters.filter((role) => issuers.includes(role))).toEqual([]);
  });

  it('solo el auditado responde hallazgos, sube evidencias y pide reprogramaciones', () => {
    for (const permission of [
      'finding.respond',
      'progress.update',
      'evidence.upload',
      'evidence.submit',
      'reschedule.request',
      'survey.answer',
    ] as const) {
      expect(rolesWithPermission(permission), permission).toEqual(['auditee']);
    }
  });

  it('el auditado no ve el PAAR ni los informes; Gerencia y Consejo solo consultan y dan acuse', () => {
    expect(hasPermission('auditee', 'plan.view')).toBe(false);
    expect(hasPermission('auditee', 'report.view')).toBe(false);
    for (const role of ['management', 'board'] as const) {
      expect(hasPermission(role, 'plan.view')).toBe(true);
      expect(hasPermission(role, 'report.create')).toBe(false);
      expect(hasPermission(role, 'finding.create')).toBe(false);
      expect(hasPermission(role, 'report.acknowledge')).toBe(true);
    }
  });

  it('la 1.ª reprogramación la aprueba un auditor; la 3.ª, la Gerencia', () => {
    expect(rolesWithPermission('reschedule.approve')).toEqual([
      'auditor',
      'chief_auditor',
      'management',
    ]);
  });

  it('el Auditor puede crear y revisar hallazgos propios, pero no emitir ni aprobar el PAAR', () => {
    expect(hasPermission('auditor', 'finding.create')).toBe(true);
    expect(hasPermission('auditor', 'action_plan.approve')).toBe(true);
    expect(hasPermission('auditor', 'report.issue')).toBe(false);
    expect(hasPermission('auditor', 'plan.approve')).toBe(false);
  });

  it('cada rol base tiene permisos definidos', () => {
    for (const role of BASE_ROLE_KEYS) {
      expect(ROLE_PERMISSIONS[role].size, role).toBeGreaterThan(0);
    }
  });
});
