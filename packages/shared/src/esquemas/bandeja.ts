import { z } from 'zod';
import { ESTADOS_HALLAZGO } from '../enumeraciones.js';

/**
 * Lo que espera una acción de la persona (RF-72, 02 §6). La interfaz traduce cada tipo a su texto y a su botón;
 * la API entrega códigos, no frases.
 */
export const TIPOS_ITEM_BANDEJA = [
  // Auditor dueño de un informe o de un hallazgo (y Jefatura cuando lo es)
  'plan_por_aprobar',
  'discrepancia_por_decidir',
  'evidencias_por_validar',
  'reprogramacion_por_decidir',
  'verificacion_posterior',
  'informe_devuelto',
  'reunion_cierre_pendiente',
  // Jefatura de Auditoría Interna
  'plan_fuera_de_plazo',
  'cierre_por_aprobar',
  'informe_por_emitir',
  'solicitud_cambio_plan',
  'programa_por_aprobar',
  'trimestral_por_enviar',
  'revision_accesos_pendiente',
  // Gerencia y órgano aprobador
  'riesgo_por_aprobar',
  'riesgo_por_conocer',
  'trimestral_por_conocer',
  'acuse_pendiente',
  // Área auditada
  'hallazgo_por_responder',
  'plan_devuelto',
  'evidencias_devueltas',
  'encuesta_pendiente',
] as const;
export type TipoItemBandeja = (typeof TIPOS_ITEM_BANDEJA)[number];

/** Urgencia del pendiente según su fecha: la misma escala de colores de las alertas de hallazgo. */
export const TONOS_ITEM_BANDEJA = ['vencido', 'por_vencer', 'en_plazo', 'neutro'] as const;
export type TonoItemBandeja = (typeof TONOS_ITEM_BANDEJA)[number];

export const esquemaItemBandeja = z.object({
  /** `tipo:identificador`, estable entre consultas. */
  id: z.string(),
  tipo: z.enum(TIPOS_ITEM_BANDEJA),
  /** Código del hallazgo, del informe o de la actividad. */
  referencia: z.string(),
  /** Título del hallazgo, asunto del informe o nombre de la actividad. */
  descripcion: z.string(),
  /** Fecha que fija la urgencia (compromiso o vencimiento), `AAAA-MM-DD`; `null` si no tiene. */
  fecha: z.string().nullable(),
  tono: z.enum(TONOS_ITEM_BANDEJA),
  /** Ruta de la aplicación donde se resuelve. */
  enlace: z.string(),
});
export type ItemBandeja = z.infer<typeof esquemaItemBandeja>;

/** `GET /bandeja`: los pendientes de quien consulta, los más urgentes primero. */
export const esquemaRespuestaBandeja = z.object({
  datos: z.array(esquemaItemBandeja),
  total: z.number().int().min(0),
});
export type RespuestaBandeja = z.infer<typeof esquemaRespuestaBandeja>;

/**
 * `GET /bandeja/resumen`: lo propio de quien consulta. El auditor ve sus hallazgos por estado; el área auditada, sus
 * compromisos y su cumplimiento histórico; los demás roles no tienen resumen personal.
 */
export const esquemaResumenPersonal = z.object({
  hoy: z.string(),
  auditor: z
    .object({
      total: z.number().int(),
      porEstado: z.array(
        z.object({
          estado: z.enum(ESTADOS_HALLAZGO),
          cantidad: z.number().int(),
          masAntiguoDias: z.number().int(),
        }),
      ),
    })
    .nullable(),
  area: z
    .object({
      compromisos: z.array(
        z.object({
          id: z.string(),
          codigo: z.string(),
          titulo: z.string(),
          fechaCompromiso: z.string(),
          diasRestantes: z.number().int(),
          reprogramaciones: z.number().int(),
          siguienteAprueba: z.enum(['auditor', 'jefatura', 'gerencia']),
        }),
      ),
      cumplimiento: z.object({
        cumplen: z.number().int(),
        exigibles: z.number().int(),
        porcentaje: z.number().nullable(),
      }),
    })
    .nullable(),
});
export type ResumenPersonal = z.infer<typeof esquemaResumenPersonal>;
