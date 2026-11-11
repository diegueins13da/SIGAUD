import { z } from 'zod';
import { esquemaFecha, esquemaIdentificador } from '../comunes.js';
import { COLORES_NIVEL_RIESGO, ESTADOS_PLAN } from '../enumeraciones.js';
import { esquemaAnioPlan } from './consultas.js';

/**
 * Entradas y respuestas del PAAR (05 §4.4, RF-10 a RF-26). En los `PATCH` todos los campos son
 * opcionales pero debe llegar al menos uno; `version` es el control de edición simultánea.
 */

const exigirAlgunCambio = (excepto: readonly string[] = []) =>
  [
    (objeto: Record<string, unknown>) =>
      Object.entries(objeto).some(
        ([clave, valor]) => !excepto.includes(clave) && valor !== undefined,
      ),
    { message: 'Debe enviar al menos un campo para cambiar' },
  ] as const;

// ───────────── Plan ─────────────

/** Orígenes de un plan nuevo. La importación desde Excel llega con T-405. */
export const ORIGENES_PLAN_NUEVO = ['en_blanco', 'copia'] as const;

export const esquemaCrearPlan = z
  .strictObject({
    anio: esquemaAnioPlan,
    origen: z.enum(ORIGENES_PLAN_NUEVO),
    copiarDesdeAnio: esquemaAnioPlan.optional(),
  })
  .refine((plan) => plan.origen !== 'copia' || plan.copiarDesdeAnio !== undefined, {
    message: 'Indique el año del plan que se copia',
    path: ['copiarDesdeAnio'],
  });
export type EntradaCrearPlan = z.infer<typeof esquemaCrearPlan>;

/** Supuestos de capacidad del plan (RF-16). */
export const esquemaCapacidadPlan = z.strictObject({
  personas: z.number().int().min(0).max(100),
  diasLaborables: z.number().int().min(0).max(366),
  horasPorDia: z.number().int().min(0).max(24),
  /** Horas de capacitación por persona. */
  horasCapacitacion: z.number().int().min(0).max(2000),
  porcentajeAdministracion: z.number().int().min(0).max(100),
  porcentajeReserva: z.number().int().min(0).max(100),
});
export type EntradaCapacidadPlan = z.infer<typeof esquemaCapacidadPlan>;

export const esquemaParContexto = z.strictObject({
  etiqueta: z.string().trim().min(1).max(100),
  valor: z.string().trim().max(500),
});

export const esquemaActualizarPlan = z
  .strictObject({
    version: z.number().int().min(1),
    contexto: z.array(esquemaParContexto).max(30),
    objetivos: z.array(z.string().trim().min(1).max(400)).max(30),
    brechas: z.array(z.string().trim().min(1).max(400)).max(30),
    capacidad: esquemaCapacidadPlan,
  })
  .partial({ contexto: true, objetivos: true, brechas: true, capacidad: true })
  .refine(...exigirAlgunCambio(['version']));
export type EntradaActualizarPlan = z.infer<typeof esquemaActualizarPlan>;

export const esquemaAprobarPlan = z.strictObject({
  /** Número de acta del órgano aprobador: el sistema lo registra, no reemplaza la sesión (01 §7). */
  acta: z.string().trim().min(1).max(100),
});
export type EntradaAprobarPlan = z.infer<typeof esquemaAprobarPlan>;

export const esquemaAnularAprobacion = z.strictObject({
  motivo: z.string().trim().min(1).max(1000),
});
export type EntradaAnularAprobacion = z.infer<typeof esquemaAnularAprobacion>;

/** Cuerpo opcional al eliminar un borrador: el motivo queda en el historial y en la bitácora (AGENTS regla 5). */
export const esquemaEliminarPlan = z
  .strictObject({ motivo: z.string().trim().max(1000).optional() })
  .optional();
export type EntradaEliminarPlan = z.infer<typeof esquemaEliminarPlan>;

export const esquemaRegistrarEnvio = z.strictObject({ enviadoEl: esquemaFecha });
export type EntradaRegistrarEnvio = z.infer<typeof esquemaRegistrarEnvio>;

// ───────────── Matriz de riesgos ─────────────

const campoUnidad = {
  nombre: z.string().trim().min(3).max(200),
  duenoProceso: z.string().trim().max(150),
  normativa: z.string().trim().max(200),
  impacto: z.number().int().min(1).max(5),
  probabilidad: z.number().int().min(1).max(5),
  /** Texto libre: una fecha, «Nunca» o «Según calendario». */
  ultimaAuditoria: z.string().trim().max(100).nullable(),
  esNormativa: z.boolean(),
  justificacion: z.string().trim().max(1000),
  justificacionSinTrabajo: z.string().trim().max(1000),
};

export const esquemaCrearUnidad = z.strictObject({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{0,9}$/, 'Empiece con una letra; use letras y números, hasta 10'),
  nombre: campoUnidad.nombre,
  duenoProceso: campoUnidad.duenoProceso.default(''),
  normativa: campoUnidad.normativa.default(''),
  impacto: campoUnidad.impacto,
  probabilidad: campoUnidad.probabilidad,
  ultimaAuditoria: campoUnidad.ultimaAuditoria.default(null),
  esNormativa: campoUnidad.esNormativa.default(false),
  justificacion: campoUnidad.justificacion.default(''),
  justificacionSinTrabajo: campoUnidad.justificacionSinTrabajo.default(''),
});
export type EntradaCrearUnidad = z.infer<typeof esquemaCrearUnidad>;

export const esquemaActualizarUnidad = z
  .strictObject(campoUnidad)
  .partial()
  .refine(...exigirAlgunCambio());
export type EntradaActualizarUnidad = z.infer<typeof esquemaActualizarUnidad>;

export const esquemaHorasAdicionales = z
  .array(
    z.strictObject({
      integranteId: esquemaIdentificador,
      horasSeguimiento: z.number().int().min(0).max(10000),
      horasInformes: z.number().int().min(0).max(10000),
    }),
  )
  .max(50);
export type EntradaHorasAdicionales = z.infer<typeof esquemaHorasAdicionales>;

// ───────────── Respuestas ─────────────

const esquemaNivelAplicado = z.object({
  nombre: z.string(),
  color: z.enum(COLORES_NIVEL_RIESGO),
});

export const esquemaRespuestaUnidad = z.object({
  codigo: z.string(),
  nombre: z.string(),
  duenoProceso: z.string(),
  normativa: z.string(),
  impacto: z.number(),
  probabilidad: z.number(),
  /** impacto × probabilidad. */
  puntaje: z.number(),
  nivel: esquemaNivelAplicado.nullable(),
  ultimaAuditoria: z.string().nullable(),
  esNormativa: z.boolean(),
  justificacion: z.string(),
  justificacionSinTrabajo: z.string(),
});
export type RespuestaUnidad = z.infer<typeof esquemaRespuestaUnidad>;

export const esquemaRespuestaPlan = z.object({
  anio: z.number(),
  estado: z.enum(ESTADOS_PLAN),
  numeroActaAprobacion: z.string().nullable(),
  aprobadoEn: z.string().nullable(),
  enviadoEn: z.string().nullable(),
  origen: z.string(),
  version: z.number(),
  contexto: z.array(esquemaParContexto),
  objetivos: z.array(z.string()),
  brechas: z.array(z.string()),
  capacidad: esquemaCapacidadPlan.nullable(),
  cantidadUnidades: z.number(),
  cantidadActividades: z.number(),
  /** `dd/mm` del año anterior al plan; `null` si no se configuró. */
  fechaLimiteEnvio: z.string().nullable(),
});
export type RespuestaPlan = z.infer<typeof esquemaRespuestaPlan>;

export const esquemaRespuestaMapaCalor = z.object({
  tamano: z.number(),
  celdas: z.array(
    z.object({
      impacto: z.number(),
      probabilidad: z.number(),
      puntaje: z.number(),
      nivel: esquemaNivelAplicado.nullable(),
      /** Códigos de las unidades que caen en la celda. */
      unidades: z.array(z.string()),
    }),
  ),
});
export type RespuestaMapaCalor = z.infer<typeof esquemaRespuestaMapaCalor>;

const esquemaUnidadClasificada = z.object({
  codigo: z.string(),
  nombre: z.string(),
  puntaje: z.number(),
  nivel: z.string().nullable(),
  justificacionSinTrabajo: z.string(),
});

export const esquemaRespuestaPrioridad = z.object({
  /** Nombres de los niveles de programación obligatoria (los más altos). */
  nivelesObligatorios: z.array(z.string()),
  ranking: z.array(
    esquemaUnidadClasificada.extend({
      mesInicio: z.number().nullable(),
      obligatoria: z.boolean(),
    }),
  ),
  /** Obligatorias sin ninguna actividad. */
  sinActividad: z.array(esquemaUnidadClasificada),
  /** De las anteriores, las que además no tienen justificación: impiden aprobar. */
  sinJustificar: z.array(esquemaUnidadClasificada),
  advertenciasOrden: z.array(
    z.object({
      codigoUnidad: z.string(),
      puntaje: z.number(),
      mesInicio: z.number(),
      anteriores: z.array(
        z.object({ codigoUnidad: z.string(), puntaje: z.number(), mesInicio: z.number() }),
      ),
    }),
  ),
});
export type RespuestaPrioridad = z.infer<typeof esquemaRespuestaPrioridad>;

const esquemaHorasPorDestino = z.object({
  basada_en_riesgo: z.number(),
  normativa: z.number(),
  continua: z.number(),
  solicitud_direccion: z.number(),
  seguimiento: z.number(),
  informes: z.number(),
});

export const esquemaRespuestaCapacidad = z.object({
  supuestos: esquemaCapacidadPlan,
  calculada: z.object({
    bruta: z.number(),
    capacitacion: z.number(),
    administracion: z.number(),
    reserva: z.number(),
    disponibles: z.number(),
    porPersona: z.number(),
  }),
  integrantes: z.array(
    z.object({
      id: z.string(),
      codigo: z.string(),
      nombre: z.string(),
      porDestino: esquemaHorasPorDestino,
      total: z.number(),
      capacidad: z.number(),
      diferencia: z.number(),
      horasSeguimiento: z.number(),
      horasInformes: z.number(),
    }),
  ),
  uso: z.array(
    z.object({ destino: z.string(), horas: z.number(), fraccionDisponible: z.number() }),
  ),
  totalAsignado: z.number(),
  diferenciaConDisponibles: z.number(),
});
export type RespuestaCapacidad = z.infer<typeof esquemaRespuestaCapacidad>;
