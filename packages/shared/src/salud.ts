import { z } from 'zod';

/** Estado de una comprobación individual del servicio (base de datos, cola, NAS, correo…). */
export const ESTADOS_COMPROBACION_SALUD = ['activo', 'caido', 'no_configurado'] as const;

export const esquemaComprobacionSalud = z.object({
  estado: z.enum(ESTADOS_COMPROBACION_SALUD),
  detalle: z.string().optional(),
});

/** Respuesta de `GET /salud` (10 §8). */
export const esquemaRespuestaSalud = z.object({
  estado: z.enum(['ok', 'degradado']),
  version: z.string(),
  modo: z.enum(['instalacion', 'normal']),
  comprobaciones: z.record(z.string(), esquemaComprobacionSalud),
});

export type ResultadoComprobacionSalud = z.infer<typeof esquemaComprobacionSalud>;
export type RespuestaSalud = z.infer<typeof esquemaRespuestaSalud>;
