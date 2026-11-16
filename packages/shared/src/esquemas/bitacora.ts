import { z } from 'zod';
import { esquemaConsultaPaginacion, esquemaFecha } from '../comunes.js';

/** Filtros de `GET /bitacora` (05 §4.10): todos opcionales; las fechas son días de negocio `AAAA-MM-DD`. */
export const esquemaConsultaBitacora = esquemaConsultaPaginacion.extend({
  /** Acción que contiene el texto, por ejemplo `hallazgo.` o `informe.emitido`. */
  accion: z.string().trim().min(1).max(80).optional(),
  /** Nombre de quien hizo la acción, o parte de él. */
  actor: z.string().trim().min(1).max(120).optional(),
  entidad: z.string().trim().min(1).max(60).optional(),
  desde: esquemaFecha.optional(),
  hasta: esquemaFecha.optional(),
  /** `csv` descarga todo lo filtrado, listo para Excel. */
  formato: z.enum(['json', 'csv']).default('json'),
});
export type ConsultaBitacora = z.infer<typeof esquemaConsultaBitacora>;

export const esquemaFilaBitacora = z.object({
  id: z.string(),
  ocurridoEn: z.string(),
  nombreActor: z.string().nullable(),
  rolActor: z.string().nullable(),
  ip: z.string().nullable(),
  accion: z.string(),
  entidad: z.string().nullable(),
  entidadId: z.string().nullable(),
  /** Valor anterior y nuevo, ya sin secretos. */
  antes: z.unknown(),
  despues: z.unknown(),
});
export type FilaBitacora = z.infer<typeof esquemaFilaBitacora>;

/** Resultado de recorrer la cadena de hashes de la bitácora (08 §7). */
export const esquemaVerificacionBitacora = z.object({
  valida: z.boolean(),
  revisadas: z.number().int(),
  /** Primera fila cuya cadena no coincide; `null` si todo es correcto. */
  idRoto: z.string().nullable(),
});
export type VerificacionBitacora = z.infer<typeof esquemaVerificacionBitacora>;
