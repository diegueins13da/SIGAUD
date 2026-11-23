import { z } from 'zod';
import { TIPOS_ACTIVIDAD } from '../enumeraciones.js';
import { esquemaAnioPlan } from './consultas.js';

/**
 * Importación del PAAR desde Excel o CSV (RF-14, 05 §4.4). Se hace en dos pasos: `POST /importaciones/plan` analiza el
 * archivo y devuelve la vista previa sin guardar nada; `POST /importaciones/:id/confirmar` guarda lo que se vio.
 */

/** `completo` lee todo el libro (matriz, trabajos, cronograma, recursos); `actividades` solo los trabajos. */
export const MODOS_IMPORTACION = ['completo', 'actividades'] as const;
export type ModoImportacionPlan = (typeof MODOS_IMPORTACION)[number];

/** Qué hacer con un trabajo que el plan ya tiene: agregarlo igual o dejar el que estaba. */
export const ESTRATEGIAS_IMPORTACION = ['agregar', 'omitir_repetidas'] as const;
export type EstrategiaImportacion = (typeof ESTRATEGIAS_IMPORTACION)[number];

/** Campos de texto que acompañan al archivo en la subida (*multipart*). */
export const esquemaCamposImportacion = z.object({
  modo: z.enum(MODOS_IMPORTACION).default('completo'),
  /** Llega como texto en el formulario de la subida; el esquema lo convierte en número. */
  anio: esquemaAnioPlan,
});

export const esquemaConfirmarImportacion = z.strictObject({
  anioDestino: esquemaAnioPlan,
  estrategia: z.enum(ESTRATEGIAS_IMPORTACION).default('agregar'),
});
export type EntradaConfirmarImportacion = z.infer<typeof esquemaConfirmarImportacion>;

export const esquemaAdvertenciaImportacion = z.object({
  codigo: z.string(),
  mensaje: z.string(),
  hoja: z.string().nullable(),
  fila: z.number().nullable(),
  /** La fila con el problema no se importa. */
  omitida: z.boolean(),
});
export type AdvertenciaImportacion = z.infer<typeof esquemaAdvertenciaImportacion>;

export const esquemaRespuestaImportacion = z.object({
  importacionId: z.string(),
  modo: z.enum(MODOS_IMPORTACION),
  anio: z.number(),
  nombreArchivo: z.string(),
  /** Ya existe un plan de ese año (en borrador): lo importado se agrega a él. */
  planExiste: z.boolean(),
  unidades: z.array(
    z.object({
      codigo: z.string(),
      nombre: z.string(),
      impacto: z.number(),
      probabilidad: z.number(),
      puntaje: z.number(),
      esNormativa: z.boolean(),
      /** La unidad ya está en el plan: no se vuelve a crear. */
      existe: z.boolean(),
    }),
  ),
  actividades: z.array(
    z.object({
      tipo: z.enum(TIPOS_ACTIVIDAD),
      codigoUnidad: z.string().nullable(),
      nombre: z.string(),
      meses: z.array(z.number()),
      textoPeriodo: z.string().nullable(),
      horas: z.array(z.object({ codigo: z.string(), horas: z.number() })),
      totalHoras: z.number(),
      /** El plan ya tiene un trabajo igual (misma unidad, tipo y nombre). */
      repetida: z.boolean(),
    }),
  ),
  advertencias: z.array(esquemaAdvertenciaImportacion),
  filasCronograma: z.number(),
  resumen: z.object({
    unidades: z.number(),
    actividades: z.number(),
    horasTotales: z.number(),
    sinMeses: z.number(),
    repetidas: z.number(),
    omitidas: z.number(),
    /** Datos del plan que solo se aplican al crear un plan nuevo. */
    trae: z.object({
      capacidad: z.boolean(),
      contexto: z.boolean(),
      objetivos: z.number(),
      brechas: z.number(),
      horasAdicionales: z.number(),
    }),
  }),
});
export type RespuestaImportacion = z.infer<typeof esquemaRespuestaImportacion>;

export const esquemaResultadoImportacion = z.object({
  anio: z.number(),
  planCreado: z.boolean(),
  unidadesCreadas: z.number(),
  unidadesOmitidas: z.number(),
  actividadesCreadas: z.number(),
  actividadesOmitidas: z.number(),
});
export type ResultadoImportacion = z.infer<typeof esquemaResultadoImportacion>;
