import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as shared from '@sigaud/shared';
import { createTestDatabase, type TestDatabase } from '../test-support/db.js';

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);

afterAll(async () => {
  await db.drop();
});

/** [constraint de la base de datos, enum de packages/shared] */
const ENUM_CONSTRAINTS: readonly (readonly [string, readonly string[]])[] = [
  ['users_auth_source', shared.AUTH_SOURCES],
  ['risk_scale_points_axis', shared.RISK_SCALE_AXES],
  ['risk_levels_color', shared.RISK_LEVEL_COLORS],
  ['indicator_definitions_operator', shared.INDICATOR_OPERATORS],
  ['indicator_definitions_kind', shared.INDICATOR_KINDS],
  ['alert_rules_key', shared.ALERT_RULE_KEYS],
  ['access_review_items_decision', shared.ACCESS_REVIEW_DECISIONS],
  ['audit_plans_status', shared.PLAN_STATUSES],
  ['plan_activities_kind', shared.ACTIVITY_KINDS],
  ['plan_activities_status', shared.ACTIVITY_STATUSES],
  ['plan_change_requests_type', shared.CHANGE_REQUEST_TYPES],
  ['plan_change_requests_status', shared.CHANGE_REQUEST_STATUSES],
  ['audit_reports_origin', shared.REPORT_ORIGINS],
  ['audit_reports_status', shared.REPORT_STATUSES],
  ['workpapers_kind', shared.EVIDENCE_KINDS],
  ['evidences_kind', shared.EVIDENCE_KINDS],
  ['report_distributions_recipient', shared.DISTRIBUTION_RECIPIENTS],
  ['quarterly_reports_status', shared.QUARTERLY_STATUSES],
  ['findings_origin', shared.REPORT_ORIGINS],
  ['findings_risk', shared.FINDING_RISKS],
  ['findings_status', shared.FINDING_STATUSES],
  ['finding_deliverables_status', shared.DELIVERABLE_STATUSES],
  ['action_plans_kind', shared.ACTION_PLAN_KINDS],
  ['action_plans_status', shared.ACTION_PLAN_STATUSES],
  ['risk_acceptances_status', shared.RISK_ACCEPTANCE_STATUSES],
  ['reschedules_level', shared.RESCHEDULE_LEVELS],
  ['reschedules_status', shared.RESCHEDULE_STATUSES],
  ['follow_up_checks_result', shared.FOLLOW_UP_RESULTS],
  ['files_storage', shared.FILE_STORAGES],
  ['outbox_messages_status', shared.OUTBOX_STATUSES],
  ['imports_kind', shared.IMPORT_KINDS],
];

function literals(definition: string): string[] {
  return [...definition.matchAll(/'([^']+)'::text/g)].map((m) => m[1] ?? '');
}

describe('enums de packages/shared y CHECK de la base de datos', () => {
  it.each(ENUM_CONSTRAINTS)('%s coincide con el enum compartido', async (constraint, values) => {
    const rows = await db.prisma.$queryRaw<{ definition: string }[]>`
      SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conname = ${constraint}`;
    const definition = rows[0]?.definition;
    expect(definition, `constraint ${constraint} no existe`).toBeDefined();
    expect([...new Set(literals(definition ?? ''))].sort()).toEqual([...values].sort());
  });

  it('las claves de rol base coinciden con el CHECK de roles', async () => {
    const rows = await db.prisma.$queryRaw<{ definition: string }[]>`
      SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conname = 'roles_key_format'`;
    const found = literals(rows[0]?.definition ?? '');
    expect(found.filter((k) => !k.startsWith('^')).sort()).toEqual(
      [...shared.BASE_ROLE_KEYS].sort(),
    );
  });
});
