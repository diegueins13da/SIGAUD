import { z } from 'zod';

export const HEALTH_CHECK_STATUS = ['up', 'down', 'not_configured'] as const;

export const healthCheckSchema = z.object({
  status: z.enum(HEALTH_CHECK_STATUS),
  detail: z.string().optional(),
});

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  mode: z.enum(['install', 'normal']),
  checks: z.record(z.string(), healthCheckSchema),
});

export type HealthCheckResult = z.infer<typeof healthCheckSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;
