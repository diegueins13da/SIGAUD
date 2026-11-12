import { z } from 'zod';
import { ALERTAS_HALLAZGO } from '../reglas-hallazgo.js';
import { esquemaConsultaPaginacion, esquemaIdentificador } from '../comunes.js';
import {
  ESTADOS_HALLAZGO,
  ESTADOS_INFORME,
  ORIGENES_INFORME,
  RIESGOS_HALLAZGO,
} from '../enumeraciones.js';

/** Parte `a,b,c` en una lista sin espacios ni elementos vacíos. */
function partirLista(texto: string): string[] {
  return texto
    .split(',')
    .map((elemento) => elemento.trim())
    .filter((elemento) => elemento !== '');
}

/**
 * Lista de valores permitidos en la dirección, por ejemplo `?estado=en_curso,plan_devuelto`
 * (05 §1). Cada elemento debe ser uno de los valores de la enumeración.
 */
function listaDe<const Valores extends readonly [string, ...string[]]>(valores: Valores) {
  return z
    .string()
    .transform(partirLista)
    .pipe(z.array(z.enum(valores)).min(1));
}

/** Filtros de `GET /hallazgos` (05 §4.6). */
export const esquemaConsultaHallazgos = esquemaConsultaPaginacion.extend({
  estado: listaDe(ESTADOS_HALLAZGO).optional(),
  origen: z.enum(ORIGENES_INFORME).optional(),
  informeId: esquemaIdentificador.optional(),
  cargoId: esquemaIdentificador.optional(),
  riesgo: z.enum(RIESGOS_HALLAZGO).optional(),
  alerta: z.enum(ALERTAS_HALLAZGO).optional(),
  /** `csv` descarga todo lo filtrado (el `.xlsx` llega con T-413). */
  formato: z.enum(['json', 'csv']).default('json'),
});
export type ConsultaHallazgos = z.infer<typeof esquemaConsultaHallazgos>;

/** Filtros de `GET /informes` (05 §4.5). */
export const esquemaConsultaInformes = esquemaConsultaPaginacion.extend({
  estado: listaDe(ESTADOS_INFORME).optional(),
  origen: z.enum(ORIGENES_INFORME).optional(),
});
export type ConsultaInformes = z.infer<typeof esquemaConsultaInformes>;

/** Año del PAAR en la ruta `/planes/:anio`. */
export const esquemaAnioPlan = z.coerce.number().int().min(2000).max(2100);
