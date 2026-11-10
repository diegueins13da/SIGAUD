import { z } from 'zod';

/** Fecha de negocio sin hora: `AAAA-MM-DD` (05 §1). */
export const esquemaFecha = z.iso.date();

export const esquemaIdentificador = z.uuid();

/** Paginación: `?pagina=1&tamanoPagina=25`, con un máximo de 100 (05 §1). */
export const TAMANO_MAXIMO_PAGINA = 100;
export const TAMANO_PAGINA_POR_DEFECTO = 25;

export const esquemaConsultaPaginacion = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamanoPagina: z.coerce
    .number()
    .int()
    .min(1)
    .max(TAMANO_MAXIMO_PAGINA)
    .default(TAMANO_PAGINA_POR_DEFECTO),
});
export type ConsultaPaginacion = z.infer<typeof esquemaConsultaPaginacion>;

/** Respuesta paginada `{ datos, pagina, tamanoPagina, total }`. */
export function esquemaPaginado<T extends z.ZodType>(esquemaElemento: T) {
  return z.object({
    datos: z.array(esquemaElemento),
    pagina: z.number().int().min(1),
    tamanoPagina: z.number().int().min(1).max(TAMANO_MAXIMO_PAGINA),
    total: z.number().int().min(0),
  });
}

/** Respuesta de éxito `{ datos }`. */
export function esquemaDatos<T extends z.ZodType>(esquemaContenido: T) {
  return z.object({ datos: esquemaContenido });
}
