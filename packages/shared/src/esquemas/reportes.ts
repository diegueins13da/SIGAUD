import { z } from 'zod';
import { ALERTAS_HALLAZGO } from '../reglas-hallazgo.js';
import { ESTADOS_HALLAZGO, ORIGENES_INFORME, RIESGOS_HALLAZGO } from '../enumeraciones.js';
import { SEMAFOROS } from './tablero.js';

/** Formatos en que se descarga un reporte (RF-81). `json` es lo que dibuja la pantalla. */
export const FORMATOS_REPORTE = ['json', 'xlsx', 'pdf'] as const;
export type FormatoReporte = (typeof FORMATOS_REPORTE)[number];

export const esquemaConsultaReporte = z.object({
  formato: z.enum(FORMATOS_REPORTE).default('json'),
});
export type ConsultaReporte = z.infer<typeof esquemaConsultaReporte>;

export const esquemaFilaReporte = z.object({
  id: z.string(),
  codigo: z.string(),
  titulo: z.string(),
  riesgo: z.enum(RIESGOS_HALLAZGO),
  area: z.string(),
  estado: z.enum(ESTADOS_HALLAZGO),
  alerta: z.enum(ALERTAS_HALLAZGO).nullable(),
  fechaCompromiso: z.string().nullable(),
  avance: z.number().int(),
  reprogramaciones: z.number().int(),
  diasVencido: z.number().int().nullable(),
  diasEnDecision: z.number().int().nullable(),
});
export type FilaReporte = z.infer<typeof esquemaFilaReporte>;

/**
 * Reporte por informe (RF-81): objetivo, periodo, indicadores, desviaciones, conclusiones y recomendaciones. Las
 * conclusiones y recomendaciones las producen reglas explícitas sobre las cifras del informe, no un texto libre.
 */
export const esquemaRespuestaReporteInforme = z.object({
  generadoEn: z.string(),
  generadoPor: z.string(),
  organizacion: z.string(),
  objetivo: z.string(),
  informe: z.object({
    id: z.string(),
    codigo: z.string(),
    asunto: z.string(),
    origen: z.enum(ORIGENES_INFORME),
    emitidoEn: z.string().nullable(),
    actividad: z.string().nullable(),
  }),
  /** Desde la emisión del informe hasta hoy, `AAAA-MM-DD`. */
  periodo: z.object({
    desde: z.string().nullable(),
    hasta: z.string(),
    dias: z.number().int().nullable(),
  }),
  indicadores: z.object({
    total: z.number().int(),
    abiertos: z.number().int(),
    cerrados: z.number().int(),
    vencidos: z.number().int(),
    porVencer: z.number().int(),
    sinPlan: z.number().int(),
    avancePromedio: z.number().int().nullable(),
    reprogramadosDosOMas: z.number().int(),
    decisionesEstancadas: z.number().int(),
    cumplimientoDeFechas: z.object({
      valor: z.number().nullable(),
      cumplen: z.number().int(),
      exigibles: z.number().int(),
      meta: z.number().nullable(),
      operador: z.enum(['>=', '<=']).nullable(),
      semaforo: z.enum(SEMAFOROS),
    }),
  }),
  umbralDias: z.number().int(),
  porRiesgo: z.array(
    z.object({
      riesgo: z.enum(RIESGOS_HALLAZGO),
      total: z.number().int(),
      abiertos: z.number().int(),
    }),
  ),
  porArea: z.array(
    z.object({
      nombre: z.string(),
      total: z.number().int(),
      abiertos: z.number().int(),
      vencidos: z.number().int(),
    }),
  ),
  hallazgos: z.array(esquemaFilaReporte),
  resumen: z.array(z.string()),
  conclusiones: z.array(z.string()),
  recomendaciones: z.array(z.string()),
});
export type RespuestaReporteInforme = z.infer<typeof esquemaRespuestaReporteInforme>;

/** Un informe emitido que se puede reportar, para la lista de la pantalla de reportes. */
export const esquemaInformeReportable = z.object({
  id: z.string(),
  codigo: z.string(),
  asunto: z.string(),
  origen: z.enum(ORIGENES_INFORME),
  emitidoEn: z.string().nullable(),
  hallazgos: z.number().int(),
});
export type InformeReportable = z.infer<typeof esquemaInformeReportable>;
