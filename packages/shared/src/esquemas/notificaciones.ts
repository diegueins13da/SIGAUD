import { z } from 'zod';

/** Notificaciones de la campana (RF-72, 05 §4.3). */
export const LIMITE_NOTIFICACIONES_POR_DEFECTO = 30;
export const LIMITE_MAXIMO_NOTIFICACIONES = 100;

/** `GET /notificaciones?noLeidas=true&limite=30`. */
export const esquemaConsultaNotificaciones = z.object({
  noLeidas: z
    .enum(['true', 'false'])
    .optional()
    .transform((valor) => valor === 'true'),
  limite: z.coerce
    .number()
    .int()
    .min(1)
    .max(LIMITE_MAXIMO_NOTIFICACIONES)
    .default(LIMITE_NOTIFICACIONES_POR_DEFECTO),
});
export type ConsultaNotificaciones = z.infer<typeof esquemaConsultaNotificaciones>;

export const esquemaRespuestaNotificacion = z.object({
  id: z.string(),
  /** Clave de la regla de alerta que la originó, o `aviso` para un texto propio. */
  tipo: z.string(),
  titulo: z.string(),
  cuerpo: z.string(),
  /** Ruta de la aplicación donde se resuelve, por ejemplo `/hallazgos/<id>`; puede faltar. */
  enlace: z.string().nullable(),
  leida: z.boolean(),
  creadaEn: z.string(),
});
export type RespuestaNotificacion = z.infer<typeof esquemaRespuestaNotificacion>;

/** Las notificaciones más recientes y cuántas siguen sin leer (en total, no solo en esta lista). */
export const esquemaRespuestaListaNotificaciones = z.object({
  datos: z.array(esquemaRespuestaNotificacion),
  noLeidas: z.number().int().min(0),
});
export type RespuestaListaNotificaciones = z.infer<typeof esquemaRespuestaListaNotificaciones>;
