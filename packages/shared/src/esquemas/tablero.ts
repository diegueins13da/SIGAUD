import { z } from 'zod';
import { ESTADOS_HALLAZGO, ORIGENES_INFORME, RIESGOS_HALLAZGO } from '../enumeraciones.js';

/** Filtro de `GET /tablero` (05 §4.8): sin origen, todos. */
export const esquemaConsultaTablero = z.object({
  origen: z.enum(ORIGENES_INFORME).optional(),
});
export type ConsultaTablero = z.infer<typeof esquemaConsultaTablero>;

/** Menos respuestas que estas y la satisfacción no se publica: con una o dos, se sabría qué área contestó. */
export const MINIMO_RESPUESTAS_SATISFACCION = 3;

/** Tramos de antigüedad de lo vencido, en días de atraso. */
export const TRAMOS_ANTIGUEDAD = ['1_30', '31_60', '61_90', 'mas_90'] as const;
export type TramoAntiguedad = (typeof TRAMOS_ANTIGUEDAD)[number];

export const esquemaRespuestaTablero = z.object({
  generadoEn: z.string(),
  /** Fecha de negocio con la que se calcularon las alertas, `AAAA-MM-DD`. */
  hoy: z.string(),
  origen: z.enum(ORIGENES_INFORME).nullable(),
  /** Las cifras de cabecera: lo que la Gerencia mira primero. */
  indicadores: z.object({
    abiertos: z.number().int(),
    vencidos: z.number().int(),
    porVencer: z.number().int(),
    sinPlan: z.number().int(),
    completados: z.number().int(),
    riesgosAsumidos: z.number().int(),
  }),
  /** ¿Cuántos hallazgos abiertos hay en cada estado? Solo los estados con casos. */
  porEstado: z.array(z.object({ estado: z.enum(ESTADOS_HALLAZGO), cantidad: z.number().int() })),
  /** ¿Qué riesgo concentran los hallazgos abiertos? */
  porRiesgo: z.array(z.object({ riesgo: z.enum(RIESGOS_HALLAZGO), cantidad: z.number().int() })),
  /** ¿Qué áreas acumulan hallazgos vencidos? De mayor a menor atraso. */
  porCargo: z.array(
    z.object({
      cargoId: z.string(),
      nombre: z.string(),
      abiertos: z.number().int(),
      vencidos: z.number().int(),
    }),
  ),
  /** ¿Hace cuánto vencieron? Días de atraso de los hallazgos vencidos, en tramos. */
  antiguedad: z.array(z.object({ tramo: z.enum(TRAMOS_ANTIGUEDAD), cantidad: z.number().int() })),
  /**
   * ¿Qué parte de las recomendaciones con plan aprobado va en plazo? Cuentan los hallazgos con plazo
   * corriendo y los completados; cumple el que no está vencido o se completó a tiempo.
   */
  recomendacionesEnPlazo: z.object({
    cumplen: z.number().int(),
    total: z.number().int(),
    porcentaje: z.number().int().nullable(),
  }),
  /** Los hallazgos asumidos como riesgo, según en qué punto de su aprobación están. */
  riesgosAsumidos: z.object({
    pendientesDeGerencia: z.number().int(),
    porConocer: z.number().int(),
    conocidos: z.number().int(),
  }),
  /** ¿Cómo evolucionan los hallazgos nuevos y los cerrados? Los últimos meses, en orden. */
  tendencia: z.array(
    z.object({ mes: z.string(), nuevos: z.number().int(), cerrados: z.number().int() }),
  ),
  /** Cumplimiento del PAAR del año en curso; `null` si no hay un plan aprobado. */
  cumplimientoPaar: z
    .object({
      anio: z.number().int(),
      ejecutados: z.number().int(),
      vigentes: z.number().int(),
      porcentaje: z.number().int().nullable(),
    })
    .nullable(),
  /** Satisfacción del auditado, promedio de 1 a 5; sin dato si hay menos respuestas que el mínimo. */
  satisfaccion: z.object({
    respuestas: z.number().int(),
    minimoParaPublicar: z.number().int(),
    claridad: z.number().nullable(),
    utilidad: z.number().nullable(),
    conducta: z.number().nullable(),
  }),
});
export type RespuestaTablero = z.infer<typeof esquemaRespuestaTablero>;
