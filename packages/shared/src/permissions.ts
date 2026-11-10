/* eslint-disable security/detect-object-injection -- las claves son uniones de strings tipadas, nunca entrada del usuario */
import type { BaseRoleKey } from './enums.js';

/**
 * Matriz de permisos por rol base. Es la fuente única de `docs/02_USER_FLOWS.md` §2.
 * Un permiso concedido aquí es necesario pero no siempre suficiente: la política del caso de uso
 * agrega las condiciones (dueño del informe o del hallazgo, nivel de reprogramación, segregación).
 */
export const PERMISSIONS = [
  // Consulta
  'dashboard.view',
  'report.view',
  'finding.view',
  // PAAR
  'plan.view',
  'plan.create',
  'plan.edit_draft',
  'plan.edit_matrix',
  'plan.delete_draft',
  'plan.approve',
  'plan.unapprove',
  'plan.register_submission',
  'plan.request_change',
  'plan.resolve_change',
  'activity.start',
  'activity.close',
  'activity.approve_program',
  // Informes
  'report.create',
  'report.edit_draft',
  'report.delete_draft',
  'report.submit_review',
  'report.retract',
  'report.issue',
  'report.return',
  'report.revert_issue',
  'report.register_closing_meeting',
  'report.acknowledge',
  'workpaper.upload',
  'workpaper.remove',
  'workpaper.review',
  // Hallazgos
  'finding.create',
  'finding.edit',
  'finding.delete',
  'finding.respond',
  'action_plan.approve',
  'action_plan.approve_out_of_term',
  'risk_acceptance.approve',
  'risk_acceptance.acknowledge',
  'progress.update',
  'evidence.upload',
  'evidence.submit',
  'evidence.validate',
  'evidence.approve_closure',
  'reschedule.request',
  'reschedule.approve',
  'follow_up.register',
  'finding.reopen',
  // Seguimiento y administración
  'quarterly.send',
  'quarterly.acknowledge',
  'survey.answer',
  'access_review.certify',
  'audit_config.manage',
  'system.manage',
  'system_log.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

type RoleMatrix = Readonly<Record<Permission, readonly BaseRoleKey[]>>;

const A = 'auditor';
const C = 'chief_auditor';
const E = 'auditee';
const M = 'management';
const B = 'board';
const S = 'admin';

const PERMISSION_ROLES: RoleMatrix = {
  'dashboard.view': [A, C, M, B],
  'report.view': [A, C, M, B],
  'finding.view': [A, C, E, M, B],

  'plan.view': [A, C, M, B],
  'plan.create': [A, C],
  'plan.edit_draft': [A, C],
  'plan.edit_matrix': [C],
  'plan.delete_draft': [A, C],
  'plan.approve': [C],
  'plan.unapprove': [C],
  'plan.register_submission': [C],
  'plan.request_change': [A, C],
  'plan.resolve_change': [C],
  'activity.start': [A, C],
  'activity.close': [A, C],
  'activity.approve_program': [C],

  'report.create': [A, C],
  'report.edit_draft': [A, C],
  'report.delete_draft': [A, C],
  'report.submit_review': [A],
  'report.retract': [A],
  'report.issue': [C],
  'report.return': [C],
  'report.revert_issue': [C],
  'report.register_closing_meeting': [A, C],
  'report.acknowledge': [M, B],
  'workpaper.upload': [A, C],
  'workpaper.remove': [A, C],
  'workpaper.review': [C],

  'finding.create': [A, C],
  'finding.edit': [A, C],
  'finding.delete': [A, C],
  'finding.respond': [E],
  'action_plan.approve': [A, C],
  'action_plan.approve_out_of_term': [C],
  'risk_acceptance.approve': [M],
  'risk_acceptance.acknowledge': [B],
  'progress.update': [E],
  'evidence.upload': [E],
  'evidence.submit': [E],
  'evidence.validate': [A, C],
  'evidence.approve_closure': [C],
  'reschedule.request': [E],
  'reschedule.approve': [A, C, M],
  'follow_up.register': [A, C],
  'finding.reopen': [A, C],

  'quarterly.send': [C],
  'quarterly.acknowledge': [B],
  'survey.answer': [E],
  'access_review.certify': [C],
  'audit_config.manage': [C],
  'system.manage': [S],
  'system_log.view': [C, S],
};

/** Permisos de cada rol base, derivados de la matriz anterior. */
export const ROLE_PERMISSIONS: Readonly<Record<BaseRoleKey, ReadonlySet<Permission>>> = (() => {
  const roles: BaseRoleKey[] = [A, C, E, M, B, S];
  const result = {} as Record<BaseRoleKey, ReadonlySet<Permission>>;
  for (const role of roles) {
    result[role] = new Set(PERMISSIONS.filter((p) => PERMISSION_ROLES[p].includes(role)));
  }
  return result;
})();

export function hasPermission(role: BaseRoleKey, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

/** Roles base que tienen el permiso (útil para pruebas y mensajes). */
export function rolesWithPermission(permission: Permission): readonly BaseRoleKey[] {
  return PERMISSION_ROLES[permission];
}

/** El Administrador no accede al contenido de auditoría (SoD-2): estos permisos nunca se le conceden. */
export const AUDIT_CONTENT_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  (p) => p !== 'system.manage' && p !== 'system_log.view',
);
