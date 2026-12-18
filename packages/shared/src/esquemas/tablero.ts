import { z } from 'zod';
import { ESTADOS_HALLAZGO, ORIGENES_INFORME } from '../enumeraciones.js';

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

/** Los indicadores clave del dashboard: cada uno responde una pregunta y dice qué requiere atención. */
export const CLAVES_INDICADOR_TABLERO = [
  'abiertos',
  'vencidos',
  'cumplimiento_fechas',
  'paar_a_la_fecha',
  'decisiones_estancadas',
  'riesgos_por_conocer',
] as const;
export type ClaveIndicadorTablero = (typeof CLAVES_INDICADOR_TABLERO)[number];

export const SEMAFOROS = ['verde', 'amarillo', 'rojo', 'sin_meta', 'sin_dato'] as const;
export type Semaforo = (typeof SEMAFOROS)[number];

export const esquemaIndicadorTablero = z.object({
  clave: z.enum(CLAVES_INDICADOR_TABLERO),
  /** `null` cuando todavía no hay base para medirlo. */
  valor: z.number().nullable(),
  unidad: z.enum(['cantidad', 'porcentaje']),
  /** La meta de la cooperativa (de `definiciones_indicador`); `null` si el indicador no tiene meta. */
  meta: z.number().nullable(),
  operador: z.enum(['>=', '<=']).nullable(),
  semaforo: z.enum(SEMAFOROS),
  /**
   * El valor con el que se compara: el de hace 30 días si se reconstruye con las fechas guardadas (hallazgos
   * abiertos) o el de la última fotografía mensual; `null` si no hay con qué comparar.
   */
  anterior: z.number().nullable(),
  /** Día (`AAAA-MM-DD`) al que corresponde `anterior`. */
  anteriorEl: z.string().nullable(),
  /** `valor - anterior`. */
  variacion: z.number().nullable(),
  /** `true` si lo que mide pide una acción ahora (hay vencidos, estancados o riesgos sin conocer). */
  atencion: z.boolean(),
  /** De dónde sale el porcentaje: `parte` de `total`. */
  base: z.object({ parte: z.number().int(), total: z.number().int() }).nullable(),
});
export type IndicadorTablero = z.infer<typeof esquemaIndicadorTablero>;

export const esquemaRespuestaTablero = z.object({
  generadoEn: z.string(),
  /** Fecha de negocio con la que se calcularon las alertas, `AAAA-MM-DD`. */
  hoy: z.string(),
  origen: z.enum(ORIGENES_INFORME).nullable(),
  indicadores: z.array(esquemaIndicadorTablero),
  /** ¿La cantidad de hallazgos abiertos sube o baja? Al cierre de cada mes, reconstruida con las fechas de alta y cierre. */
  /** Al cierre de cada mes: abiertos y vencidos (ADR-103). */
  serieAbiertos: z.array(
    z.object({ mes: z.string(), abiertos: z.number().int(), vencidos: z.number().int() }),
  ),
  /** ¿Dónde se detiene el seguimiento? Hallazgos que esperan una decisión interna y desde cuándo. */
  decisiones: z.object({
    total: z.number().int(),
    estancados: z.number().int(),
    umbralDias: z.number().int(),
    masAntiguoDias: z.number().int(),
    porEstado: z.array(
      z.object({
        estado: z.enum(ESTADOS_HALLAZGO),
        cantidad: z.number().int(),
        estancados: z.number().int(),
        masAntiguoDias: z.number().int(),
      }),
    ),
  }),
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
  /** Avance del PAAR del año en curso frente a lo que ya debía estar hecho; `null` sin un plan aprobado o enviado. */
  paar: z
    .object({
      anio: z.number().int(),
      /** Trabajos cuyo último mes planificado ya llegó. */
      planificadasALaFecha: z.number().int(),
      ejecutadasDeEllas: z.number().int(),
      atrasadas: z.array(
        z.object({ codigo: z.string(), nombre: z.string(), mes: z.number().int() }),
      ),
      vigentes: z.number().int(),
      ejecutadasEnElAnio: z.number().int(),
    })
    .nullable(),
  /**
   * Cómo se reparte la cartera de hallazgos: lo abierto por su alerta (en plazo, por vencer, vencido o sin plan) y lo
   * cerrado. Suma el total de hallazgos de los informes emitidos.
   */
  distribucion: z.object({
    enPlazo: z.number().int(),
    porVencer: z.number().int(),
    vencidos: z.number().int(),
    sinPlan: z.number().int(),
    cerrados: z.number().int(),
  }),
  /**
   * Lo que conviene atender: los hallazgos críticos (vencidos, o de riesgo alto por vencer o sin plan) y lo que vence
   * en los próximos días. Cada lista trae solo los primeros y el total.
   */
  accion: z.object({
    criticos: z.object({
      total: z.number().int(),
      filas: z.array(
        z.object({
          id: z.string(),
          codigo: z.string(),
          titulo: z.string(),
          riesgo: z.enum(['alto', 'medio', 'bajo']),
          area: z.string(),
          alerta: z.enum(['sin_plan', 'en_plazo', 'por_vencer', 'vencido', 'cerrado']),
          diasVencido: z.number().int(),
          motivo: z.enum(['vencido', 'riesgo_alto_por_vencer', 'riesgo_alto_sin_plan']),
        }),
      ),
    }),
    proximos: z.object({
      total: z.number().int(),
      ventanaDias: z.number().int(),
      filas: z.array(
        z.object({
          id: z.string(),
          codigo: z.string(),
          titulo: z.string(),
          riesgo: z.enum(['alto', 'medio', 'bajo']),
          area: z.string(),
          fechaCompromiso: z.string(),
          diasRestantes: z.number().int(),
        }),
      ),
    }),
  }),
  /** Cómo va cada informe con hallazgos pendientes: cerrados, vencidos y en curso; los más rezagados primero. */
  porInforme: z.array(
    z.object({
      id: z.string(),
      codigo: z.string(),
      asunto: z.string(),
      total: z.number().int(),
      cerrados: z.number().int(),
      vencidos: z.number().int(),
      enCurso: z.number().int(),
    }),
  ),
  /** Cobertura del PAAR del año por nivel de riesgo; `null` sin un plan aprobado o enviado. */
  cobertura: z
    .object({
      anio: z.number().int(),
      niveles: z.array(
        z.object({
          nombre: z.string(),
          unidades: z.number().int(),
          ejecutadas: z.number().int(),
          programadas: z.number().int(),
          sinTrabajo: z.number().int(),
        }),
      ),
    })
    .nullable(),
  /** ¿A quién le falta acusar recibo de los informes emitidos? */
  acuses: z.object({
    total: z.number().int(),
    pendientes: z.number().int(),
    masAntiguoDias: z.number().int(),
  }),
  /**
   * ¿Qué informes llevan días sin salir? Solo para quien trabaja los borradores (Auditoría y Jefatura); `null` para
   * los demás roles, que no ven informes sin emitir.
   */
  informesEnProceso: z
    .object({
      total: z.number().int(),
      masAntiguoDias: z.number().int(),
      porEtapa: z.array(
        z.object({
          estado: z.enum(['borrador', 'en_revision', 'devuelto']),
          cantidad: z.number().int(),
          masAntiguoDias: z.number().int(),
        }),
      ),
    })
    .nullable(),
  /** Los hallazgos asumidos como riesgo, según en qué punto de su aprobación están. */
  riesgosAsumidos: z.object({
    pendientesDeGerencia: z.number().int(),
    porConocer: z.number().int(),
    conocidos: z.number().int(),
  }),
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

/** Vista de hallazgos del dashboard (H2 a H7): tiempos, cumplimiento, reprogramaciones, reincidencia y concentración. */
export const esquemaRespuestaVistaHallazgos = z.object({
  generadoEn: z.string(),
  hoy: z.string(),
  origen: z.enum(ORIGENES_INFORME).nullable(),
  /** Mínimo de casos para que una cifra por área o por riesgo se considere una muestra. */
  minimoDeCasos: z.number().int(),
  parametros: z.object({
    diasParaResponder: z.number().int(),
    plazoDeCierre: z.object({
      alto: z.number().int(),
      medio: z.number().int(),
      bajo: z.number().int(),
    }),
    metaCumplimiento: z.number().nullable(),
  }),
  /** Cuántos hallazgos hay en cada estado y en cada riesgo (ADR-103). Solo cuenta hallazgos de informes emitidos. */
  distribucion: z.object({
    porEstado: z.array(z.object({ estado: z.string(), total: z.number().int() })),
    porRiesgo: z.array(
      z.object({ riesgo: z.enum(['alto', 'medio', 'bajo']), total: z.number().int() }),
    ),
  }),
  respuesta: z.array(
    z.object({
      nombre: z.string(),
      casos: z.number().int(),
      medianaDias: z.number().int(),
      suficiente: z.boolean(),
      fueraDeMeta: z.boolean(),
    }),
  ),
  cierre: z.array(
    z.object({
      riesgo: z.enum(['alto', 'medio', 'bajo']),
      casos: z.number().int(),
      medianaDias: z.number().int().nullable(),
      plazoMaximo: z.number().int(),
      fueraDelPlazo: z.number().int(),
      suficiente: z.boolean(),
    }),
  ),
  cumplimiento: z.array(
    z.object({
      clave: z.string(),
      nombre: z.string(),
      riesgo: z.enum(['alto', 'medio', 'bajo']).nullable(),
      exigibles: z.number().int(),
      cumplen: z.number().int(),
      porcentaje: z.number().nullable(),
      suficiente: z.boolean(),
    }),
  ),
  reprogramaciones: z.array(
    z.object({
      nombre: z.string(),
      emitidos: z.number().int(),
      reprogramados: z.number().int(),
      veces: z.number().int(),
      mayorCorrimientoDias: z.number().int(),
    }),
  ),
  reincidencia: z.object({ reincidentes: z.number().int(), total: z.number().int() }),
  concentracion: z.array(
    z.object({
      nombre: z.string(),
      alto: z.number().int(),
      medio: z.number().int(),
      bajo: z.number().int(),
      total: z.number().int(),
    }),
  ),
  conclusiones: z.array(z.string()),
});
export type RespuestaVistaHallazgos = z.infer<typeof esquemaRespuestaVistaHallazgos>;
