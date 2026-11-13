import { z } from 'zod';
import { esquemaFecha, esquemaIdentificador } from '../comunes.js';
import {
  ESTADOS_HALLAZGO,
  NIVELES_REPROGRAMACION,
  ORIGENES_INFORME,
  RESULTADOS_VERIFICACION,
  RIESGOS_HALLAZGO,
} from '../enumeraciones.js';
import { ALERTAS_HALLAZGO } from '../reglas-hallazgo.js';

/** Esquemas de los hallazgos (05 §4.6, RF-40, RF-51). Los usan la API y la interfaz. */

const texto = (maximo: number) => z.string().trim().max(maximo);

const camposDelHallazgo = {
  titulo: texto(300).min(1),
  condicion: texto(5000).min(1),
  criterio: texto(5000),
  causaRaiz: texto(5000),
  recomendacion: texto(5000),
  riesgo: z.enum(RIESGOS_HALLAZGO),
  /** Área responsable (cargo). */
  cargoId: esquemaIdentificador,
  /** Lo que el área debe entregar como evidencia (un único entregable por hallazgo, RF-45). */
  entregable: texto(1000).min(1),
};

export const esquemaCrearHallazgo = z.strictObject({
  informeId: esquemaIdentificador,
  ...camposDelHallazgo,
  criterio: camposDelHallazgo.criterio.default(''),
  causaRaiz: camposDelHallazgo.causaRaiz.default(''),
  recomendacion: camposDelHallazgo.recomendacion.default(''),
});
export type EntradaCrearHallazgo = z.infer<typeof esquemaCrearHallazgo>;

export const esquemaActualizarHallazgo = z
  .strictObject({
    titulo: camposDelHallazgo.titulo.optional(),
    condicion: camposDelHallazgo.condicion.optional(),
    criterio: camposDelHallazgo.criterio.optional(),
    causaRaiz: camposDelHallazgo.causaRaiz.optional(),
    recomendacion: camposDelHallazgo.recomendacion.optional(),
    riesgo: camposDelHallazgo.riesgo.optional(),
    cargoId: camposDelHallazgo.cargoId.optional(),
    entregable: camposDelHallazgo.entregable.optional(),
    version: z.number().int().min(1),
  })
  .refine((datos) => Object.keys(datos).some((clave) => clave !== 'version'), {
    message: 'Indique al menos un dato para cambiar',
  });
export type EntradaActualizarHallazgo = z.infer<typeof esquemaActualizarHallazgo>;

/** Eliminar un hallazgo exige el motivo, que queda en la bitácora y en su historial. */
export const esquemaEliminarHallazgo = z.strictObject({ motivo: texto(1000).min(1) });
export type EntradaEliminarHallazgo = z.infer<typeof esquemaEliminarHallazgo>;

export const esquemaRespuestaResumenHallazgo = z.object({
  id: z.string(),
  codigo: z.string(),
  titulo: z.string(),
  riesgo: z.enum(RIESGOS_HALLAZGO),
  estado: z.enum(ESTADOS_HALLAZGO),
  origen: z.enum(ORIGENES_INFORME),
  informe: z.object({ id: z.string(), codigo: z.string() }),
  cargo: z.object({ id: z.string(), area: z.string() }),
  fechaCompromiso: z.string().nullable(),
  porcentajeAvance: z.number(),
  cantidadReprogramaciones: z.number(),
  version: z.number(),
  alerta: z.enum(ALERTAS_HALLAZGO).nullable(),
  /** Qué puede hacer con este hallazgo quien consulta (dueño y estado del informe). */
  acciones: z.object({
    editar: z.boolean(),
    eliminar: z.boolean(),
    /** El área (titular o suplente) puede responder: acepta, discrepa o asume el riesgo. */
    responder: z.boolean(),
    /** Quien corresponde al nivel en curso puede aprobar o devolver el plan. */
    revisarPlan: z.boolean(),
    /** El auditor dueño puede mantener el hallazgo o aceptar el descargo. */
    decidirDiscrepancia: z.boolean(),
    /** La Gerencia puede aprobar o rechazar el riesgo que el área propone asumir (SoD-7). */
    decidirRiesgo: z.boolean(),
    /** El área registra su avance, sube o quita evidencias (plan aprobado y entregable abierto). */
    gestionarEvidencias: z.boolean(),
    /** El auditor dueño puede registrar el resultado de la verificación posterior. */
    registrarVerificacion: z.boolean(),
    /** El área puede pedir una fecha compromiso nueva (hallazgo en curso y sin otra solicitud pendiente). */
    solicitarReprogramacion: z.boolean(),
    /** Quien corresponde al nivel de la solicitud pendiente puede aprobarla o rechazarla. */
    decidirReprogramacion: z.boolean(),
    /** El auditor dueño valida o devuelve las evidencias enviadas (1.er nivel). */
    validarEvidencias: z.boolean(),
    /** La Jefatura aprueba o devuelve el cierre de un hallazgo de riesgo alto (2.º nivel). */
    aprobarCierre: z.boolean(),
    /** El auditor dueño puede reabrir un hallazgo cerrado por error. */
    reabrir: z.boolean(),
    enviarEvidencias: z.boolean(),
    retirarEnvio: z.boolean(),
    /** El órgano aprobador puede registrar el acta de conocimiento del riesgo asumido. */
    tomarConocimiento: z.boolean(),
  }),
});
export type RespuestaResumenHallazgo = z.infer<typeof esquemaRespuestaResumenHallazgo>;

// ───────────── Respuesta de la administración (F-05) ─────────────

/** Las tres posturas del área auditada ante un hallazgo (RF-41). */
export const esquemaResponderHallazgo = z.discriminatedUnion('postura', [
  z.strictObject({
    postura: z.literal('acepta'),
    accion: texto(2000).min(1),
    ejecutor: texto(200).min(1),
    fechaPropuesta: esquemaFecha,
  }),
  z.strictObject({ postura: z.literal('discrepa'), argumento: texto(5000).min(1) }),
  z.strictObject({ postura: z.literal('asume_riesgo'), justificacion: texto(5000).min(1) }),
]);
export type EntradaResponderHallazgo = z.infer<typeof esquemaResponderHallazgo>;

/**
 * Rechazar un riesgo asumido exige el motivo y tomar conocimiento, el número de acta. Se validan en el caso de
 * uso para responder con el código de negocio `MOTIVO_REQUERIDO` o `ACTA_REQUERIDA` (05 §3).
 */
export const esquemaMotivoRiesgo = z.strictObject({ motivo: texto(1000) });
export type EntradaMotivoRiesgo = z.infer<typeof esquemaMotivoRiesgo>;
export const esquemaActaRiesgo = z.strictObject({ acta: texto(200) });
export type EntradaActaRiesgo = z.infer<typeof esquemaActaRiesgo>;

// ───────────── Avance y evidencias (F-06) ─────────────

/** Reabrir un hallazgo cerrado exige el motivo, que el área verá. */
export const esquemaReabrirHallazgo = z.strictObject({ motivo: texto(1000).min(1) });
export type EntradaReabrirHallazgo = z.infer<typeof esquemaReabrirHallazgo>;

// ───────────── Reprogramación (F-07, RF-48) ─────────────

export const esquemaSolicitarReprogramacion = z.strictObject({
  fechaNueva: esquemaFecha,
  motivo: texto(1000).min(1),
});
export type EntradaSolicitarReprogramacion = z.infer<typeof esquemaSolicitarReprogramacion>;

/** Quién aprobará la solicitud, según cuántas reprogramaciones lleva el hallazgo. */
export const esquemaRespuestaSolicitudReprogramacion = z.object({
  nivel: z.enum(NIVELES_REPROGRAMACION),
});
export type RespuestaSolicitudReprogramacion = z.infer<
  typeof esquemaRespuestaSolicitudReprogramacion
>;

/** Aprobar admite una nota; rechazar exige el motivo (se valida en el caso de uso: `MOTIVO_REQUERIDO`). */
export const esquemaDecisionReprogramacion = z.strictObject({ nota: texto(1000).optional() });
export type EntradaDecisionReprogramacion = z.infer<typeof esquemaDecisionReprogramacion>;

// ───────────── Verificación posterior y reincidencia (F-08, RF-49) ─────────────

/** `nota` es lo encontrado: obligatoria si el resultado es «reincidente» (se valida en el caso de uso). */
export const esquemaRegistrarVerificacion = z.strictObject({
  resultado: z.enum(RESULTADOS_VERIFICACION),
  nota: texto(2000).optional(),
});
export type EntradaRegistrarVerificacion = z.infer<typeof esquemaRegistrarVerificacion>;

export const esquemaRespuestaVerificacion = z.object({
  /** El hallazgo de reincidencia (`<original>-R`), si el resultado fue «reincidente». */
  hallazgoNuevo: z.object({ id: z.string(), codigo: z.string() }).nullable(),
});
export type RespuestaVerificacion = z.infer<typeof esquemaRespuestaVerificacion>;

export const esquemaActualizarAvance = z.strictObject({
  porcentajeAvance: z.number().int().min(0).max(100),
});
export type EntradaActualizarAvance = z.infer<typeof esquemaActualizarAvance>;

/** Devolver el plan o mantener un hallazgo discrepado exige la observación. */
export const esquemaNotaHallazgo = z.strictObject({ nota: texto(1000).min(1) });
export type EntradaNotaHallazgo = z.infer<typeof esquemaNotaHallazgo>;

export const esquemaRespuestaAlResponder = z.object({
  /** La fecha propuesta supera el plazo máximo: además del auditor, aprueba la Jefatura (RF-42). */
  requiereJefatura: z.boolean(),
  /** Última fecha permitida sin la aprobación de la Jefatura (solo si acepta con plan). */
  fechaLimite: z.string().nullable(),
});
export type RespuestaAlResponder = z.infer<typeof esquemaRespuestaAlResponder>;

/** Detalle del hallazgo: su resumen más el plan, el riesgo asumido, el entregable y el historial. */
export const esquemaRespuestaDetalleHallazgo = esquemaRespuestaResumenHallazgo.extend({
  condicion: z.string(),
  criterio: z.string(),
  causaRaiz: z.string(),
  recomendacion: z.string(),
  levantadoPor: z.string(),
  fechaCompromisoOriginal: z.string().nullable(),
  cerradoEl: z.string().nullable(),
  reincidenciaDe: z.object({ id: z.string(), codigo: z.string() }).nullable(),
  /** Plazo máximo según el riesgo y última fecha permitida si se respondiera hoy (RF-42). */
  plazoMaximo: z.object({ dias: z.number(), fechaLimite: z.string() }),
  planAccion: z
    .object({
      postura: z.string(),
      estado: z.string(),
      accion: z.string().nullable(),
      ejecutor: z.string().nullable(),
      fechaPropuesta: z.string().nullable(),
      excedePlazo: z.boolean(),
      argumento: z.string().nullable(),
      notaRevision: z.string().nullable(),
    })
    .nullable(),
  riesgoAsumido: z
    .object({
      estado: z.string(),
      justificacion: z.string(),
      motivoRechazo: z.string().nullable(),
      actaOrgano: z.string().nullable(),
      decididoEn: z.string().nullable(),
      conocidoEn: z.string().nullable(),
    })
    .nullable(),
  entregable: z
    .object({
      descripcion: z.string(),
      estado: z.string(),
      notaDevolucion: z.string().nullable(),
      evidencias: z.array(
        z.object({
          id: z.string(),
          nombre: z.string(),
          tipo: z.string(),
          version: z.number(),
          sha256: z.string().nullable(),
          tamanoBytes: z.number(),
          url: z.string().nullable(),
          archivoId: z.string().nullable(),
          subidoEn: z.string(),
        }),
      ),
    })
    .nullable(),
  verificacionPosterior: z
    .object({
      venceEl: z.string(),
      /** Ya llegó el día de la verificación: desde entonces aparece pendiente para el auditor. */
      vencida: z.boolean(),
      resultado: z.enum(RESULTADOS_VERIFICACION).nullable(),
      nota: z.string().nullable(),
      verificadoEn: z.string().nullable(),
      hallazgoNuevo: z.object({ id: z.string(), codigo: z.string() }).nullable(),
    })
    .nullable(),
  reprogramaciones: z.array(
    z.object({
      id: z.string(),
      fechaOrigen: z.string(),
      fechaNueva: z.string(),
      motivo: z.string(),
      nivel: z.enum(NIVELES_REPROGRAMACION),
      estado: z.string(),
      notaDecision: z.string().nullable(),
    }),
  ),
  /** Quién aprobaría la próxima reprogramación, según cuántas lleva (RF-48). */
  proximaReprogramacion: z.enum(NIVELES_REPROGRAMACION),
  /** La bitácora del hallazgo: cada movimiento con quién lo hizo, cuándo y sus datos (solo valores simples). */
  eventos: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      nombreActor: z.string(),
      ocurridoEn: z.string(),
      datos: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
    }),
  ),
});
export type RespuestaDetalleHallazgo = z.infer<typeof esquemaRespuestaDetalleHallazgo>;

/** Una apertura de una evidencia (RF-46): quién, cuándo y desde dónde. Solo la ve el equipo de auditoría. */
export const esquemaRespuestaAccesoEvidencia = z.object({
  id: z.string(),
  evidencia: z.object({ id: z.string(), nombre: z.string(), version: z.number() }),
  usuario: z.string(),
  ocurridoEn: z.string(),
  ip: z.string().nullable(),
});
export type RespuestaAccesoEvidencia = z.infer<typeof esquemaRespuestaAccesoEvidencia>;
