import { z } from 'zod';
import { esquemaFecha, esquemaIdentificador } from '../comunes.js';
import { ESTADOS_INFORME, ORIGENES_INFORME, TIPOS_ADJUNTO } from '../enumeraciones.js';

/**
 * Esquemas de los informes de auditoría, sus papeles de trabajo y la reunión de cierre
 * (05 §4.5, RF-30 a RF-36). Los usan la API y la interfaz.
 */

const asunto = z.string().trim().min(1).max(300);
const textoLargo = z.string().trim().min(1).max(1000);

// ───────────── Informe ─────────────

export const esquemaCrearInforme = z.strictObject({
  /** Sin código, el sistema lo genera con el patrón del origen (`{aaaa}` y `{n}`). */
  codigo: z.string().trim().min(1).max(60).optional(),
  asunto,
  origen: z.enum(ORIGENES_INFORME),
  /** Actividad del PAAR a la que responde el informe. */
  actividadId: esquemaIdentificador.optional(),
});
export type EntradaCrearInforme = z.infer<typeof esquemaCrearInforme>;

export const esquemaActualizarInforme = z
  .strictObject({
    asunto: asunto.optional(),
    actividadId: esquemaIdentificador.nullable().optional(),
    version: z.number().int().min(1),
  })
  .refine((datos) => datos.asunto !== undefined || datos.actividadId !== undefined, {
    message: 'Indique al menos un dato para cambiar',
  });
export type EntradaActualizarInforme = z.infer<typeof esquemaActualizarInforme>;

/** Eliminar un borrador exige el motivo, que queda en la bitácora. */
export const esquemaEliminarInforme = z.strictObject({ motivo: textoLargo });
export type EntradaEliminarInforme = z.infer<typeof esquemaEliminarInforme>;

/** Devolver un informe en revisión exige la observación. */
export const esquemaDevolverInforme = z.strictObject({ nota: textoLargo });
export type EntradaDevolverInforme = z.infer<typeof esquemaDevolverInforme>;

/** Revertir una emisión exige el motivo. */
export const esquemaRevertirEmision = z.strictObject({ motivo: textoLargo });
export type EntradaRevertirEmision = z.infer<typeof esquemaRevertirEmision>;

// ───────────── Reunión de cierre (RF-33) ─────────────

export const esquemaReunionCierre = z.strictObject({
  realizadaEl: esquemaFecha,
  numeroActa: z.string().trim().min(1).max(100),
  asistentes: z.string().trim().max(2000).default(''),
  /** Si el área auditada entregó respuesta escrita dentro del plazo. */
  respuestaEscrita: z.boolean(),
});
export type EntradaReunionCierre = z.infer<typeof esquemaReunionCierre>;

// ───────────── Papeles de trabajo (RF-32) ─────────────

/** Papel de trabajo registrado como enlace (SharePoint); el archivo se sube por *multipart*. */
export const esquemaAgregarEnlacePapel = z.strictObject({
  nombre: z.string().trim().min(1).max(200),
  url: z.url({ protocol: /^https$/, hostname: z.regexes.domain }).max(2000),
});
export type EntradaAgregarEnlacePapel = z.infer<typeof esquemaAgregarEnlacePapel>;

// ───────────── Encuesta de satisfacción (RF-35) ─────────────

const calificacion = z.number().int().min(1).max(5);

export const esquemaResponderEncuesta = z.strictObject({
  claridad: calificacion,
  utilidad: calificacion,
  conducta: calificacion,
  comentario: z.string().trim().max(1000).optional(),
});
export type EntradaResponderEncuesta = z.infer<typeof esquemaResponderEncuesta>;

/** Una encuesta pendiente (o ya respondida) de un área del auditado. */
export const esquemaRespuestaEncuestaDelArea = z.object({
  id: z.string(),
  area: z.string(),
  respondida: z.boolean(),
});
export type RespuestaEncuestaDelArea = z.infer<typeof esquemaRespuestaEncuestaDelArea>;

/** Resultado agregado para el equipo de auditoría: anónimo, sin área ni persona (04 §encuestas). */
export const esquemaRespuestaResultadoEncuesta = z.object({
  total: z.number(),
  respondidas: z.number(),
  promedios: z
    .object({ claridad: z.number(), utilidad: z.number(), conducta: z.number() })
    .nullable(),
  comentarios: z.array(z.string()),
});
export type RespuestaResultadoEncuesta = z.infer<typeof esquemaRespuestaResultadoEncuesta>;

// ───────────── Respuestas ─────────────

export const REQUISITOS_DE_EMISION = ['papeles', 'reunion_cierre'] as const;
export type RequisitoDeEmision = (typeof REQUISITOS_DE_EMISION)[number];

export const esquemaRespuestaPreparacion = z.object({
  papelesRevisados: z.number(),
  papelesTotal: z.number(),
  reunionCierre: z.boolean(),
  listo: z.boolean(),
  faltantes: z.array(z.enum(REQUISITOS_DE_EMISION)),
});
export type RespuestaPreparacion = z.infer<typeof esquemaRespuestaPreparacion>;

export const esquemaRespuestaResumenInforme = z.object({
  id: z.string(),
  codigo: z.string(),
  asunto: z.string(),
  origen: z.enum(ORIGENES_INFORME),
  estado: z.enum(ESTADOS_INFORME),
  emitidoEn: z.string().nullable(),
  version: z.number(),
});
export type RespuestaResumenInforme = z.infer<typeof esquemaRespuestaResumenInforme>;

export const esquemaRespuestaPapelTrabajo = z.object({
  id: z.string(),
  nombre: z.string(),
  tipo: z.enum(TIPOS_ADJUNTO),
  /** Solo en los enlaces. */
  url: z.string().nullable(),
  /** Solo en los archivos del NAS. */
  archivoId: z.string().nullable(),
  tamanoBytes: z.number().nullable(),
  sha256: z.string().nullable(),
  subidoPor: z.string(),
  subidoEn: z.string(),
  revisado: z.boolean(),
  revisadoPor: z.string().nullable(),
  revisadoEn: z.string().nullable(),
});
export type RespuestaPapelTrabajo = z.infer<typeof esquemaRespuestaPapelTrabajo>;

/** Acciones que la persona que consulta puede hacer sobre este informe, según su rol y su relación con él. */
export const esquemaAccionesInforme = z.object({
  editar: z.boolean(),
  eliminar: z.boolean(),
  enviarRevision: z.boolean(),
  retirar: z.boolean(),
  devolver: z.boolean(),
  emitir: z.boolean(),
  revertirEmision: z.boolean(),
  /** Gerencia o el órgano aprobador pueden confirmar la recepción del informe emitido. */
  darAcuse: z.boolean(),
  registrarReunion: z.boolean(),
  /** El dueño puede cargar hallazgos mientras el informe se prepara. */
  cargarHallazgos: z.boolean(),
  subirPapeles: z.boolean(),
  revisarPapeles: z.boolean(),
});
export type AccionesInforme = z.infer<typeof esquemaAccionesInforme>;

export const esquemaRespuestaDetalleInforme = esquemaRespuestaResumenInforme.extend({
  actividad: z.object({ codigo: z.string(), nombre: z.string() }).nullable(),
  dueno: z.object({ id: z.string(), nombre: z.string() }).nullable(),
  notaDevolucion: z.string().nullable(),
  carpetaNas: z.string().nullable(),
  cantidadHallazgos: z.number(),
  papelesTrabajo: z.array(esquemaRespuestaPapelTrabajo),
  reunionCierre: z
    .object({
      realizadaEl: z.string(),
      numeroActa: z.string(),
      asistentes: z.string(),
      respuestaEscrita: z.boolean(),
    })
    .nullable(),
  distribuciones: z.array(z.object({ destinatario: z.string(), acuseEn: z.string().nullable() })),
  preparacion: esquemaRespuestaPreparacion,
  /** Solo para el equipo de auditoría y con el informe emitido. */
  encuesta: esquemaRespuestaResultadoEncuesta.nullable(),
  acciones: esquemaAccionesInforme,
});
export type RespuestaDetalleInforme = z.infer<typeof esquemaRespuestaDetalleInforme>;
