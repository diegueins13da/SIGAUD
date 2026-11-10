import { describe, expect, it } from 'vitest';
import { dateOnlySchema, paginationQuerySchema } from './common.js';
import {
  BUSINESS_ERROR_CODES,
  TECHNICAL_ERRORS,
  errorResponseSchema,
  httpStatusFor,
  isBusinessError,
} from './errors.js';

describe('códigos de error (05 §2–3)', () => {
  it('los errores de negocio responden 422 y los técnicos su propio estado', () => {
    for (const code of BUSINESS_ERROR_CODES) expect(httpStatusFor(code), code).toBe(422);
    expect(httpStatusFor('NOT_FOUND')).toBe(404);
    expect(httpStatusFor('SOD_VIOLATION')).toBe(403);
    expect(httpStatusFor('VERSION_CONFLICT')).toBe(409);
    expect(httpStatusFor('UPGRADE_REQUIRED')).toBe(503);
  });

  it('ningún código técnico coincide con uno de negocio', () => {
    for (const code of Object.keys(TECHNICAL_ERRORS)) expect(isBusinessError(code)).toBe(false);
    expect(isBusinessError('REPORT_NOT_READY')).toBe(true);
  });

  it('el cuerpo de error sigue el formato documentado', () => {
    const parsed = errorResponseSchema.parse({
      error: {
        code: 'PLAN_TERM_EXCEEDED',
        message: 'Proposed date exceeds max term',
        details: { maxDate: '2027-02-06' },
        fields: { proposedDate: 'OUT_OF_TERM' },
      },
    });
    expect(parsed.error.code).toBe('PLAN_TERM_EXCEEDED');
    expect(() => errorResponseSchema.parse({ error: { code: 'X' } })).toThrow();
  });
});

describe('esquemas comunes', () => {
  it('acepta solo fechas de negocio YYYY-MM-DD válidas', () => {
    expect(dateOnlySchema.safeParse('2027-02-06').success).toBe(true);
    expect(dateOnlySchema.safeParse('06/02/2027').success).toBe(false);
    expect(dateOnlySchema.safeParse('2027-02-30').success).toBe(false);
  });

  it('pagina con valores por defecto y máximo de 100', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '100' })).toEqual({
      page: 3,
      pageSize: 100,
    });
    expect(paginationQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });
});
