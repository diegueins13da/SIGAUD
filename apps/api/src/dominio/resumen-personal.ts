import {
  ESTADOS_HALLAZGO,
  ESTADOS_HALLAZGO_CERRADO,
  diasEntre,
  type EstadoHallazgo,
} from '@sigaud/shared';
import { cumplimientoDeFechas } from './indicadores.js';
import { nivelDeReprogramacion } from './reprogramacion.js';

type NivelReprogramacion = ReturnType<typeof nivelDeReprogramacion>;

/**
 * Resumen personal de la bandeja (B2, B4 y B5): lo que cada persona necesita para organizar su trabajo, con las
 * mismas fechas y la misma definición de cumplimiento que el resto del producto. Nunca compara personas entre sí: es
 * el estado de lo propio.
 */

export interface HallazgoPersonal {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly estado: EstadoHallazgo;
  /** `AAAA-MM-DD`. */
  readonly fechaCompromiso: string | null;
  readonly cerradoEl: string | null;
  readonly reprogramaciones: number;
  /** Desde cuándo está en su estado actual, `AAAA-MM-DD`. */
  readonly enEstadoDesde: string;
}

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

export interface ResumenDelAuditor {
  readonly total: number;
  readonly porEstado: { estado: EstadoHallazgo; cantidad: number; masAntiguoDias: number }[];
}

/** B2 · Los hallazgos que levantó el auditor, por estado, con los días del más antiguo en ese estado. */
export function resumenDelAuditor(
  hallazgos: readonly HallazgoPersonal[],
  hoy: string,
): ResumenDelAuditor {
  const abiertos = hallazgos.filter((fila) => !esCerrado(fila.estado));
  const porEstado = ESTADOS_HALLAZGO.map((estado) => {
    const filas = abiertos.filter((fila) => fila.estado === estado);
    return {
      estado,
      cantidad: filas.length,
      masAntiguoDias: Math.max(0, ...filas.map((fila) => diasEntre(fila.enEstadoDesde, hoy))),
    };
  }).filter((fila) => fila.cantidad > 0);
  return { total: abiertos.length, porEstado };
}

export interface CompromisoDelArea {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly fechaCompromiso: string;
  /** Negativo si ya venció. */
  readonly diasRestantes: number;
  readonly reprogramaciones: number;
  /** Quién aprobaría la siguiente reprogramación (RF-48). */
  readonly siguienteAprueba: NivelReprogramacion;
}

export interface ResumenDelArea {
  readonly compromisos: CompromisoDelArea[];
  readonly cumplimiento: {
    readonly cumplen: number;
    readonly exigibles: number;
    readonly porcentaje: number | null;
  };
}

/** B4 y B5 · Los compromisos abiertos del área, los más próximos primero, y su cumplimiento histórico. */
export function resumenDelArea(
  hallazgos: readonly HallazgoPersonal[],
  hoy: string,
): ResumenDelArea {
  const compromisos = hallazgos
    .filter((fila) => fila.estado === 'en_curso' && fila.fechaCompromiso !== null)
    .map((fila): CompromisoDelArea => ({
      id: fila.id,
      codigo: fila.codigo,
      titulo: fila.titulo,
      fechaCompromiso: fila.fechaCompromiso ?? '',
      diasRestantes: diasEntre(hoy, fila.fechaCompromiso ?? hoy),
      reprogramaciones: fila.reprogramaciones,
      siguienteAprueba: nivelDeReprogramacion(fila.reprogramaciones),
    }))
    .sort((a, b) => a.diasRestantes - b.diasRestantes || a.codigo.localeCompare(b.codigo));
  const medido = cumplimientoDeFechas(
    hallazgos.map((fila) => ({
      estado: fila.estado,
      riesgo: 'medio',
      cargoId: '',
      fechaCompromiso: fila.fechaCompromiso,
      cerradoEl: fila.cerradoEl,
      creadoEl: '',
      enEstadoDesde: fila.enEstadoDesde,
    })),
    hoy,
  );
  return {
    compromisos,
    cumplimiento: {
      cumplen: medido.cumplen,
      exigibles: medido.exigibles,
      porcentaje: medido.porcentaje,
    },
  };
}
