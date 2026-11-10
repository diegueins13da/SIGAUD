import { z } from 'zod';

/**
 * Códigos de error estables de la API (05 §2–3). La interfaz los traduce; el mensaje de la API
 * es solo para registros y depuración.
 */

/** Errores técnicos y su estado HTTP. */
export const TECHNICAL_ERRORS = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  SOD_VIOLATION: 403,
  CSRF_INVALID: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  VERSION_CONFLICT: 409,
  DUPLICATE: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  NOT_INSTALLED: 503,
  UPGRADE_REQUIRED: 503,
} as const;

/** Reglas de negocio incumplidas: siempre HTTP 422. */
export const BUSINESS_ERROR_CODES = [
  'PLAN_EMPTY',
  'PLAN_LOCKED',
  'PLAN_YEAR_EXISTS',
  'MINUTES_REQUIRED',
  'REASON_REQUIRED',
  'INDEPENDENCE_NOT_DECLARED',
  'REPORT_NOT_READY',
  'REPORT_HAS_ACTIVITY',
  'WORKPAPER_REVIEWED',
  'PLAN_TERM_EXCEEDED',
  'DATE_NOT_FUTURE',
  'EVIDENCE_REQUIRED',
  'EVIDENCE_LOCKED',
  'RESCHEDULE_PENDING',
  'MEMBER_HAS_HOURS',
  'POSITION_HAS_FINDINGS',
  'RISK_LEVELS_INVALID',
  'ONE_ROLE_PER_PERSON',
  'FILE_TYPE_NOT_ALLOWED',
  'FILE_TOO_LARGE',
  'URL_DOMAIN_NOT_ALLOWED',
] as const;

export type TechnicalErrorCode = keyof typeof TECHNICAL_ERRORS;
export type BusinessErrorCode = (typeof BUSINESS_ERROR_CODES)[number];
export type ErrorCode = TechnicalErrorCode | BusinessErrorCode;

export const BUSINESS_ERROR_STATUS = 422;

export function httpStatusFor(code: ErrorCode): number {
  if (code in TECHNICAL_ERRORS) return TECHNICAL_ERRORS[code as TechnicalErrorCode];
  return BUSINESS_ERROR_STATUS;
}

export function isBusinessError(code: string): code is BusinessErrorCode {
  return (BUSINESS_ERROR_CODES as readonly string[]).includes(code);
}

/** Forma del cuerpo de error (05 §2). */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
