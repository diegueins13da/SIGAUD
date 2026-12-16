import { z } from 'zod';
import { esquemaConsultaPaginacion, esquemaFecha, esquemaIdentificador } from '../comunes.js';
import {
  COLORES_NIVEL_RIESGO,
  ESTADOS_ACTIVIDAD,
  ESTADOS_PLAN,
  ESTADOS_SOLICITUD_CAMBIO,
  TIPOS_ACTIVIDAD,
  TIPOS_SOLICITUD_CAMBIO,
} from '../enumeraciones.js';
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
    error: 'Indique el año del plan que se copia',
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

// ───────────── Actividades y cronograma ─────────────

const esquemaCodigoUnidad = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9]{0,9}$/);

const esquemaMeses = z
  .array(z.number().int().min(1).max(12))
  .max(12)
  .transform((meses) => [...new Set(meses)].sort((a, b) => a - b));

/** Horas planificadas de una persona del equipo en la actividad (RF-15); sin horas, no aparece. */
export const esquemaHorasDeActividad = z.strictObject({
  integranteId: esquemaIdentificador,
  horas: z.number().int().min(1).max(10000),
});
export type EntradaHorasDeActividad = z.infer<typeof esquemaHorasDeActividad>;

const campoActividad = {
  nombre: z.string().trim().min(3).max(200),
  objetivo: z.string().trim().max(1000),
  tipo: z.enum(TIPOS_ACTIVIDAD),
  codigoUnidad: esquemaCodigoUnidad.nullable(),
  meses: esquemaMeses,
  /** El periodo tal como lo escribe la persona («Según calendario SEPS»); los meses son lo que cuenta. */
  textoPeriodo: z.string().trim().max(200).nullable(),
  /** Quién pidió la actividad: solo en las de tipo `solicitud_direccion`. */
  solicitadaPor: z.string().trim().max(150).nullable(),
  fechaSolicitud: esquemaFecha.nullable(),
  horas: z.array(esquemaHorasDeActividad).max(50),
};

export const esquemaCrearActividad = z.strictObject({
  nombre: campoActividad.nombre,
  objetivo: campoActividad.objetivo.default(''),
  tipo: campoActividad.tipo,
  codigoUnidad: campoActividad.codigoUnidad.default(null),
  meses: campoActividad.meses.default([]),
  textoPeriodo: campoActividad.textoPeriodo.default(null),
  solicitadaPor: campoActividad.solicitadaPor.default(null),
  fechaSolicitud: campoActividad.fechaSolicitud.default(null),
  horas: campoActividad.horas.default([]),
});
export type EntradaCrearActividad = z.infer<typeof esquemaCrearActividad>;

export const esquemaActualizarActividad = z
  .strictObject({ ...campoActividad, version: z.number().int().min(1) })
  .partial({
    nombre: true,
    objetivo: true,
    tipo: true,
    codigoUnidad: true,
    meses: true,
    textoPeriodo: true,
    solicitadaPor: true,
    fechaSolicitud: true,
    horas: true,
  })
  .refine(...exigirAlgunCambio(['version']));
export type EntradaActualizarActividad = z.infer<typeof esquemaActualizarActividad>;

/** Marca o desmarca un mes en el cronograma con un solo clic. */
export const esquemaAlternarMes = z.strictObject({
  mes: z.number().int().min(1).max(12),
  activo: z.boolean(),
  version: z.number().int().min(1),
});
export type EntradaAlternarMes = z.infer<typeof esquemaAlternarMes>;

export const esquemaAgregarDesdeCatalogo = z.strictObject({
  actividadesNormativasIds: z.array(esquemaIdentificador).min(1).max(100),
});
export type EntradaAgregarDesdeCatalogo = z.infer<typeof esquemaAgregarDesdeCatalogo>;

export const esquemaEliminarActividad = z
  .strictObject({ motivo: z.string().trim().max(1000).optional() })
  .optional();
export type EntradaEliminarActividad = z.infer<typeof esquemaEliminarActividad>;

// ───────────── Solicitudes de cambio al plan aprobado (F-03) ─────────────

/** Lo que se puede cambiar de una actividad con una solicitud de tipo `modificar` (los mismos campos que en borrador). */
export const esquemaCambiosDeActividad = z
  .strictObject({
    nombre: campoActividad.nombre,
    objetivo: campoActividad.objetivo,
    tipo: campoActividad.tipo,
    codigoUnidad: campoActividad.codigoUnidad,
    meses: campoActividad.meses,
    textoPeriodo: campoActividad.textoPeriodo,
    solicitadaPor: campoActividad.solicitadaPor,
    fechaSolicitud: campoActividad.fechaSolicitud,
    horas: campoActividad.horas,
  })
  .partial()
  .refine(...exigirAlgunCambio());

const motivoDelCambio = z.string().trim().min(1).max(1000);

/** Pide un cambio al plan aprobado. El motivo es obligatorio en los cuatro tipos (RF-18). */
export const esquemaCrearSolicitudCambio = z.discriminatedUnion('tipo', [
  z.strictObject({
    tipo: z.literal('agregar'),
    motivo: motivoDelCambio,
    datos: esquemaCrearActividad,
  }),
  z.strictObject({
    tipo: z.literal('modificar'),
    motivo: motivoDelCambio,
    actividadId: esquemaIdentificador,
    datos: esquemaCambiosDeActividad,
  }),
  z.strictObject({
    tipo: z.literal('reprogramar'),
    motivo: motivoDelCambio,
    actividadId: esquemaIdentificador,
    /** Mes en que pasa a empezar la actividad; los demás meses conservan su separación. */
    datos: z.strictObject({ mesDestino: z.number().int().min(1).max(12) }),
  }),
  z.strictObject({
    tipo: z.literal('cancelar'),
    motivo: motivoDelCambio,
    actividadId: esquemaIdentificador,
  }),
]);
export type EntradaCrearSolicitudCambio = z.infer<typeof esquemaCrearSolicitudCambio>;
export type EntradaCambiosDeActividad = z.infer<typeof esquemaCambiosDeActividad>;

export const esquemaRechazarSolicitudCambio = z.strictObject({ motivo: motivoDelCambio });
export type EntradaRechazarSolicitudCambio = z.infer<typeof esquemaRechazarSolicitudCambio>;

/** Filtro de la lista: solo las pendientes, o todas. */
export const esquemaConsultaSolicitudesCambio = z.object({
  estado: z.enum(ESTADOS_SOLICITUD_CAMBIO).optional(),
});
export type ConsultaSolicitudesCambio = z.infer<typeof esquemaConsultaSolicitudesCambio>;

// ───────────── Ejecución de una actividad (F-02) ─────────────

export const esquemaIniciarActividad = z.strictObject({
  /** Referencia al programa de auditoría: nombre del archivo o enlace en el repositorio de la cooperativa. */
  referenciaPrograma: z.string().trim().min(1).max(500),
  /** Área a la que se le notifica el inicio. */
  cargoNotificadoId: esquemaIdentificador,
  /** Declaración de independencia: `false` equivale a «tengo un posible conflicto» y no permite iniciar. */
  independencia: z.boolean(),
});
export type EntradaIniciarActividad = z.infer<typeof esquemaIniciarActividad>;

export const esquemaDevolverPrograma = z.strictObject({ nota: z.string().trim().min(1).max(1000) });
export type EntradaDevolverPrograma = z.infer<typeof esquemaDevolverPrograma>;

export const esquemaCerrarActividad = z.strictObject({
  horasReales: z.number().int().min(0).max(100000),
  diasTrabajoCampo: z.number().int().min(0).max(366).optional(),
  /** Informe con el que se cerró el trabajo, si ya existe. */
  informeId: esquemaIdentificador.optional(),
});
export type EntradaCerrarActividad = z.infer<typeof esquemaCerrarActividad>;

/** Cuerpo opcional de revertir el inicio y de reabrir: el motivo queda en el historial. */
export const esquemaMotivoOpcional = z
  .strictObject({ motivo: z.string().trim().max(1000).optional() })
  .optional();
export type EntradaMotivoOpcional = z.infer<typeof esquemaMotivoOpcional>;

// ───────────── Indicadores del plan (RF-21) ─────────────

export const esquemaRegistrarIndicador = z.strictObject({
  /** Valor del indicador manual, como porcentaje o cantidad según su definición. */
  valor: z.number().int().min(0).max(100000),
});
export type EntradaRegistrarIndicador = z.infer<typeof esquemaRegistrarIndicador>;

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

export const esquemaRespuestaActividad = z.object({
  id: z.string(),
  codigo: z.string(),
  nombre: z.string(),
  objetivo: z.string(),
  tipo: z.enum(TIPOS_ACTIVIDAD),
  estado: z.enum(ESTADOS_ACTIVIDAD),
  codigoUnidad: z.string().nullable(),
  meses: z.array(z.number()),
  textoPeriodo: z.string().nullable(),
  noPlanificada: z.boolean(),
  solicitadaPor: z.string().nullable(),
  fechaSolicitud: z.string().nullable(),
  /** Del catálogo normativo del que viene, si se agregó desde allí. */
  actividadNormativaId: z.string().nullable(),
  horas: z.array(
    z.object({
      integranteId: z.string(),
      codigo: z.string(),
      nombre: z.string(),
      horas: z.number(),
    }),
  ),
  totalHoras: z.number(),
  version: z.number(),
  /** La solicitud de cambio sin resolver sobre esta actividad (F-03); `null` si no hay. */
  horasReales: z.number().nullable(),
  diasTrabajoCampo: z.number().nullable(),
  informeId: z.string().nullable(),
  /** El inicio formal (F-02): programa, área notificada, independencia y aprobación. `null` si no se ha iniciado. */
  inicio: z
    .object({
      referenciaPrograma: z.string(),
      cargoNotificado: z.string().nullable(),
      declaradaPor: z.string(),
      declaradaEn: z.string(),
      aprobadoPor: z.string().nullable(),
      aprobadoEn: z.string().nullable(),
      notaDevolucion: z.string().nullable(),
    })
    .nullable(),
  cambioPendiente: z
    .object({
      solicitudId: z.string(),
      tipo: z.enum(TIPOS_SOLICITUD_CAMBIO),
      motivo: z.string(),
      solicitadoPor: z.string(),
    })
    .nullable(),
});
export type RespuestaActividad = z.infer<typeof esquemaRespuestaActividad>;

export const esquemaRespuestaCatalogoNormativo = z.object({
  id: z.string(),
  nombre: z.string(),
  periodicidad: z.string(),
  horasSugeridas: z.number(),
  responsable: z.object({ id: z.string(), codigo: z.string(), nombre: z.string() }).nullable(),
  /** Meses que se entienden de la periodicidad; vacío si no se reconoció (hay que marcarlos a mano). */
  mesesSugeridos: z.array(z.number()),
  periodoReconocido: z.boolean(),
  /** Código de la actividad del plan que ya viene de este ítem; `null` si aún no se agregó. */
  yaEnPlan: z.string().nullable(),
});
export type RespuestaCatalogoNormativo = z.infer<typeof esquemaRespuestaCatalogoNormativo>;

export const esquemaRespuestaAgregarDesdeCatalogo = z.object({
  agregadas: z.array(z.string()),
  /** Ítems que ya estaban en el plan y por eso no se repitieron. */
  omitidas: z.array(z.string()),
});
export type RespuestaAgregarDesdeCatalogo = z.infer<typeof esquemaRespuestaAgregarDesdeCatalogo>;

export const esquemaRespuestaSolicitudCambio = z.object({
  id: z.string(),
  tipo: z.enum(TIPOS_SOLICITUD_CAMBIO),
  estado: z.enum(ESTADOS_SOLICITUD_CAMBIO),
  actividadId: z.string().nullable(),
  codigoActividad: z.string().nullable(),
  nombreActividad: z.string().nullable(),
  /** Los datos propuestos, tal como los envió quien pidió el cambio. */
  datos: z.record(z.string(), z.unknown()),
  motivo: z.string(),
  solicitadoPor: z.string(),
  solicitadoEn: z.string(),
  resueltoPor: z.string().nullable(),
  resueltoEn: z.string().nullable(),
  motivoRechazo: z.string().nullable(),
});
export type RespuestaSolicitudCambio = z.infer<typeof esquemaRespuestaSolicitudCambio>;

/** Resultado de pedir un cambio: queda pendiente, o se aplica de inmediato si lo pide la Jefatura. */
export const esquemaRespuestaCrearSolicitudCambio = z.object({
  id: z.string(),
  estado: z.enum(ESTADOS_SOLICITUD_CAMBIO),
});
export type RespuestaCrearSolicitudCambio = z.infer<typeof esquemaRespuestaCrearSolicitudCambio>;

export const esquemaRespuestaCambioPlan = z.object({
  id: z.string(),
  ocurridoEn: z.string(),
  nombreActor: z.string(),
  rolActor: z.string(),
  accion: z.string(),
  objeto: z.string(),
  antes: z.string().nullable(),
  despues: z.string().nullable(),
  motivo: z.string().nullable(),
  /** `true` mientras el plan era un borrador: se muestra aparte del historial formal. */
  faseBorrador: z.boolean(),
  solicitudCambioId: z.string().nullable(),
});
export type RespuestaCambioPlan = z.infer<typeof esquemaRespuestaCambioPlan>;

export const esquemaConsultaCambiosPlan = esquemaConsultaPaginacion.extend({
  fase: z.enum(['borrador', 'formal']).optional(),
  formato: z.enum(['json', 'csv']).default('json'),
});
export type ConsultaCambiosPlan = z.infer<typeof esquemaConsultaCambiosPlan>;

/** Áreas a las que se puede notificar o asignar hallazgos. recibeHallazgos: usa hallazgos y tiene responsable (ADR-091). */
export const esquemaRespuestaCargoNotificable = z.object({
  id: z.string(),
  area: z.string(),
  recibeHallazgos: z.boolean(),
});
export type RespuestaCargoNotificable = z.infer<typeof esquemaRespuestaCargoNotificable>;

/** Un indicador del plan con su valor y si cumple la meta (RF-21). */
export const esquemaRespuestaIndicador = z.object({
  clave: z.string(),
  nombre: z.string(),
  criterio: z.string(),
  operador: z.enum(['>=', '<=']),
  meta: z.number(),
  tipo: z.enum(['automatico', 'manual']),
  /** `null` si todavía no hay dato: no hay nada que medir o el indicador manual no se ha registrado. */
  valor: z.number().nullable(),
  cumple: z.boolean().nullable(),
  /** De qué cantidades sale el valor, por ejemplo «9 de 15 trabajos». */
  detalle: z.string().nullable(),
  /** Por qué no hay valor aún; solo si `valor` es `null`. */
  sinDato: z
    .enum(['sin_base', 'sin_calculo', 'requiere_informes', 'requiere_hallazgos', 'sin_registro'])
    .nullable(),
});
export type RespuestaIndicador = z.infer<typeof esquemaRespuestaIndicador>;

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
