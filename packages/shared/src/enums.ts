/**
 * Enums de negocio como uniones de strings (07 §5). Los valores coinciden con los CHECK de la
 * base de datos (migración `constraints_and_triggers`); una prueba de integración lo verifica.
 */

export const BASE_ROLE_KEYS = [
  'auditor',
  'chief_auditor',
  'auditee',
  'management',
  'board',
  'admin',
] as const;
export type BaseRoleKey = (typeof BASE_ROLE_KEYS)[number];

export const AUTH_SOURCES = ['local', 'ldap', 'entra'] as const;
export type AuthSource = (typeof AUTH_SOURCES)[number];

// ── Configuración ──
export const RISK_LEVEL_COLORS = ['green', 'yellow', 'orange', 'red', 'purple', 'blue'] as const;
export type RiskLevelColor = (typeof RISK_LEVEL_COLORS)[number];

export const RISK_SCALE_AXES = ['impact', 'probability'] as const;
export type RiskScaleAxis = (typeof RISK_SCALE_AXES)[number];

export const INDICATOR_OPERATORS = ['>=', '<='] as const;
export type IndicatorOperator = (typeof INDICATOR_OPERATORS)[number];

export const INDICATOR_KINDS = ['auto', 'manual'] as const;
export type IndicatorKind = (typeof INDICATOR_KINDS)[number];

export const AUTO_INDICATOR_KEYS = [
  'compliance',
  'coverage',
  'normative_on_time',
  'reports_30d',
  'recs_on_time',
  'hours_deviation',
] as const;
export type AutoIndicatorKey = (typeof AUTO_INDICATOR_KEYS)[number];

export const ALERT_RULE_KEYS = [
  'report_issued',
  'no_plan_after',
  'due_soon',
  'overdue',
  'overdue_escalation',
  'holder_change',
  'approval_request',
  'weekly_digest',
] as const;
export type AlertRuleKey = (typeof ALERT_RULE_KEYS)[number];

export const ACCESS_REVIEW_DECISIONS = ['keep', 'revoke'] as const;
export type AccessReviewDecision = (typeof ACCESS_REVIEW_DECISIONS)[number];

// ── PAAR ──
export const PLAN_STATUSES = ['draft', 'approved', 'submitted'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const ACTIVITY_KINDS = ['risk_based', 'normative', 'continuous'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export const ACTIVITY_STATUSES = [
  'planned',
  'start_pending',
  'in_progress',
  'rescheduled',
  'done',
  'cancelled',
] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const CHANGE_REQUEST_TYPES = ['add', 'modify', 'reschedule', 'cancel'] as const;
export type ChangeRequestType = (typeof CHANGE_REQUEST_TYPES)[number];

export const CHANGE_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'applied'] as const;
export type ChangeRequestStatus = (typeof CHANGE_REQUEST_STATUSES)[number];

export const IMPORT_KINDS = ['plan_full', 'plan_activities'] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

// ── Informes ──
/** Tipo de auditoría del informe: Informática (INF) o Interna (INT). No restringe quién lo crea (Q-09). */
export const REPORT_ORIGINS = ['INF', 'INT'] as const;
export type ReportOrigin = (typeof REPORT_ORIGINS)[number];

export const REPORT_STATUSES = ['draft', 'in_review', 'returned', 'issued'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const EVIDENCE_KINDS = ['nas', 'sharepoint'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const DISTRIBUTION_RECIPIENTS = ['management', 'board'] as const;
export type DistributionRecipient = (typeof DISTRIBUTION_RECIPIENTS)[number];

export const QUARTERLY_STATUSES = ['draft', 'sent', 'acknowledged'] as const;
export type QuarterlyStatus = (typeof QUARTERLY_STATUSES)[number];

// ── Hallazgos ──
export const FINDING_RISKS = ['high', 'medium', 'low'] as const;
export type FindingRisk = (typeof FINDING_RISKS)[number];

export const FINDING_STATUSES = [
  'awaiting_response',
  'plan_pending_auditor',
  'plan_pending_chief',
  'plan_returned',
  'disputed',
  'risk_pending_management',
  'in_progress',
  'evidence_pending_auditor',
  'evidence_pending_chief',
  'completed',
  'risk_accepted',
  'dismissed',
] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

/** Estados en los que el hallazgo ya no requiere seguimiento. */
export const CLOSED_FINDING_STATUSES = ['completed', 'risk_accepted', 'dismissed'] as const;

export const DELIVERABLE_STATUSES = [
  'preparing',
  'submitted',
  'returned',
  'pending_chief',
  'approved',
] as const;
export type DeliverableStatus = (typeof DELIVERABLE_STATUSES)[number];

export const ACTION_PLAN_KINDS = ['accept', 'dispute', 'accept_risk'] as const;
export type ActionPlanKind = (typeof ACTION_PLAN_KINDS)[number];

export const ACTION_PLAN_STATUSES = [
  'pending_auditor',
  'pending_chief',
  'approved',
  'returned',
  'dispute_open',
  'dispute_accepted',
  'superseded',
] as const;
export type ActionPlanStatus = (typeof ACTION_PLAN_STATUSES)[number];

export const RISK_ACCEPTANCE_STATUSES = [
  'pending_management',
  'approved',
  'rejected',
  'acknowledged',
] as const;
export type RiskAcceptanceStatus = (typeof RISK_ACCEPTANCE_STATUSES)[number];

export const RESCHEDULE_LEVELS = ['auditor', 'chief', 'management'] as const;
export type RescheduleLevel = (typeof RESCHEDULE_LEVELS)[number];

export const RESCHEDULE_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type RescheduleStatus = (typeof RESCHEDULE_STATUSES)[number];

export const FOLLOW_UP_RESULTS = ['confirmed', 'recurrent'] as const;
export type FollowUpResult = (typeof FOLLOW_UP_RESULTS)[number];

// ── Archivos y correo ──
export const FILE_STORAGES = ['nas', 'db'] as const;
export type FileStorage = (typeof FILE_STORAGES)[number];

export const OUTBOX_STATUSES = ['pending', 'sent', 'failed'] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];
