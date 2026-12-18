import {
  ESTADOS_HALLAZGO_CERRADO,
  ESTADOS_HALLAZGO_CON_PLAZO,
  diasEntre,
  type EstadoHallazgo,
} from '@sigaud/shared';
import { mesesHasta, type HallazgoParaTablero } from './tablero.js';

/**
 * Indicadores del dashboard (RF-80, RF-21) con una fórmula única y probada. Cada función responde una pregunta
 * concreta y devuelve las partes del cálculo (numerador y denominador), no solo el porcentaje, para que la
 * pantalla pueda explicar de dónde sale la cifra.
 */

export type SemaforoIndicador = 'verde' | 'amarillo' | 'rojo' | 'sin_meta' | 'sin_dato';

/** Un valor dentro de este margen (en proporción de la meta) por debajo de ella es «atención»; más lejos, «rojo». */
export const MARGEN_DE_ATENCION = 0.1;

/**
 * Semáforo de un indicador frente a su meta. Con operador `>=` (más es mejor) cumple quien llega a la meta; con
 * `<=` (menos es mejor) cumple quien no la supera. El margen de atención es una proporción de la meta.
 */
export function semaforoDe(
  valor: number | null,
  meta: number | null,
  operador: '>=' | '<=' | null,
): SemaforoIndicador {
  if (valor === null) return 'sin_dato';
  if (meta === null || operador === null) return 'sin_meta';
  if (operador === '>=') {
    if (valor >= meta) return 'verde';
    return valor >= meta * (1 - MARGEN_DE_ATENCION) ? 'amarillo' : 'rojo';
  }
  if (valor <= meta) return 'verde';
  return valor <= meta * (1 + MARGEN_DE_ATENCION) ? 'amarillo' : 'rojo';
}

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

/** Hallazgos abiertos en un día: ya existían y todavía no se habían cerrado. Se reconstruye con las fechas de alta y cierre. */
function estabaAbiertoAl(h: HallazgoParaTablero, dia: string): boolean {
  return h.creadoEl <= dia && (!esCerrado(h.estado) || (h.cerradoEl !== null && h.cerradoEl > dia));
}

export function abiertosAl(hallazgos: readonly HallazgoParaTablero[], dia: string): number {
  return hallazgos.filter((h) => estabaAbiertoAl(h, dia)).length;
}

/**
 * Hallazgos vencidos al cierre de `dia`: abiertos con plazo cuya fecha compromiso ya había pasado. Usa la fecha
 * compromiso vigente (no reconstruye las reprogramaciones), así que es una aproximación para meses anteriores.
 */
export function vencidosAl(hallazgos: readonly HallazgoParaTablero[], dia: string): number {
  return hallazgos.filter(
    (h) =>
      estabaAbiertoAl(h, dia) &&
      (ESTADOS_HALLAZGO_CON_PLAZO as readonly string[]).includes(h.estado) &&
      h.fechaCompromiso !== null &&
      h.fechaCompromiso < dia,
  ).length;
}

/** Último día de un mes `AAAA-MM`. */
function ultimoDiaDelMes(mes: string): string {
  const [anio = 0, numero = 1] = mes.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, numero, 0));
  return fecha.toISOString().slice(0, 10);
}

/** Hallazgos abiertos y vencidos al cierre de cada uno de los últimos meses (el actual, hasta hoy), del más antiguo al actual. */
export function serieDeAbiertos(
  hallazgos: readonly HallazgoParaTablero[],
  hoy: string,
  cantidadDeMeses: number,
): { mes: string; abiertos: number; vencidos: number }[] {
  return mesesHasta(hoy, cantidadDeMeses).map((mes) => {
    const cierre = ultimoDiaDelMes(mes);
    const dia = cierre < hoy ? cierre : hoy;
    return { mes, abiertos: abiertosAl(hallazgos, dia), vencidos: vencidosAl(hallazgos, dia) };
  });
}

/** Un día más `dias` días, como `AAAA-MM-DD`. */
export function sumarDias(dia: string, dias: number): string {
  const fecha = new Date(`${dia}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

/**
 * Cumplimiento de las fechas compromiso: de las recomendaciones cuya fecha ya llegó (o que ya se completaron),
 * cuántas se cumplieron a tiempo. Una recomendación que sigue en curso y aún no vence todavía no es exigible, y no
 * se cuenta como cumplida ni como incumplida (Q-12). Una reprogramación aprobada mueve la fecha vigente.
 */
export function cumplimientoDeFechas(
  hallazgos: readonly HallazgoParaTablero[],
  hoy: string,
): { cumplen: number; exigibles: number; porcentaje: number | null } {
  let cumplen = 0;
  let exigibles = 0;
  for (const h of hallazgos) {
    if (h.estado === 'completado') {
      exigibles += 1;
      if (h.fechaCompromiso === null || h.cerradoEl === null || h.cerradoEl <= h.fechaCompromiso) {
        cumplen += 1;
      }
    } else if (
      (ESTADOS_HALLAZGO_CON_PLAZO as readonly string[]).includes(h.estado) &&
      h.fechaCompromiso !== null &&
      h.fechaCompromiso <= hoy
    ) {
      // Con el plan corriendo y la fecha ya cumplida sin cerrarse: es exigible y no se cumplió.
      exigibles += 1;
    }
  }
  return {
    cumplen,
    exigibles,
    porcentaje: exigibles === 0 ? null : Math.round((cumplen / exigibles) * 100),
  };
}

/** Estados en los que el hallazgo espera una decisión de Auditoría Interna, la Gerencia o el órgano aprobador. */
export const ESTADOS_ESPERANDO_DECISION = [
  'plan_por_aprobar_auditor',
  'plan_por_aprobar_jefatura',
  'discrepancia',
  'riesgo_por_aprobar_gerencia',
  'evidencia_por_validar_auditor',
  'evidencia_por_aprobar_jefatura',
] as const satisfies readonly EstadoHallazgo[];

export interface EsperaPorEstado {
  readonly estado: EstadoHallazgo;
  readonly cantidad: number;
  readonly estancados: number;
  /** Días de la espera más larga en este estado. */
  readonly masAntiguoDias: number;
}

/**
 * Cuellos de botella: hallazgos que esperan una decisión interna y desde cuándo. Un hallazgo está «estancado»
 * cuando lleva `umbralDias` días o más en el mismo estado. Es lo que el seguimiento por fecha compromiso no ve,
 * porque mientras alguien no decide no corre ningún plazo.
 */
export function cuellosDeDecision(
  hallazgos: readonly HallazgoParaTablero[],
  hoy: string,
  umbralDias: number,
): {
  total: number;
  estancados: number;
  masAntiguoDias: number;
  porEstado: EsperaPorEstado[];
} {
  const grupos = new Map<
    EstadoHallazgo,
    { cantidad: number; estancados: number; masAntiguo: number }
  >();
  let total = 0;
  let estancados = 0;
  let masAntiguo = 0;
  for (const h of hallazgos) {
    if (!(ESTADOS_ESPERANDO_DECISION as readonly string[]).includes(h.estado)) continue;
    const dias = h.enEstadoDesde === null ? 0 : Math.max(0, diasEntre(h.enEstadoDesde, hoy));
    const grupo = grupos.get(h.estado) ?? { cantidad: 0, estancados: 0, masAntiguo: 0 };
    grupo.cantidad += 1;
    if (dias >= umbralDias) grupo.estancados += 1;
    grupo.masAntiguo = Math.max(grupo.masAntiguo, dias);
    grupos.set(h.estado, grupo);
    total += 1;
    if (dias >= umbralDias) estancados += 1;
    masAntiguo = Math.max(masAntiguo, dias);
  }
  return {
    total,
    estancados,
    masAntiguoDias: masAntiguo,
    porEstado: ESTADOS_ESPERANDO_DECISION.flatMap((estado) => {
      const grupo = grupos.get(estado);
      return grupo
        ? [
            {
              estado,
              cantidad: grupo.cantidad,
              estancados: grupo.estancados,
              masAntiguoDias: grupo.masAntiguo,
            },
          ]
        : [];
    }).toSorted((a, b) => b.masAntiguoDias - a.masAntiguoDias),
  };
}

export interface ActividadParaIndicador {
  readonly codigo: string;
  readonly nombre: string;
  readonly estado: string;
  /** Meses del año en que está planificada (1 a 12). */
  readonly meses: readonly number[];
}

/**
 * Cumplimiento del PAAR **a la fecha**: de los trabajos que debían haber terminado ya (su último mes planificado
 * es el actual o uno anterior), cuántos están ejecutados. Medirlo contra el año completo hace parecer atrasado a un
 * plan que va al día: en marzo, el 42 % de ejecución puede ser lo planificado.
 */
export function cumplimientoPaarALaFecha(
  actividades: readonly ActividadParaIndicador[],
  mesActual: number,
): {
  planificadas: number;
  ejecutadas: number;
  porcentaje: number | null;
  atrasadas: { codigo: string; nombre: string; mes: number }[];
  vigentes: number;
  ejecutadasEnElAnio: number;
} {
  const conMeses = actividades.filter((a) => a.meses.length > 0);
  const debidas = conMeses.filter((a) => Math.max(...a.meses) <= mesActual);
  const ejecutadas = debidas.filter((a) => a.estado === 'ejecutada').length;
  return {
    planificadas: debidas.length,
    ejecutadas,
    porcentaje: debidas.length === 0 ? null : Math.round((ejecutadas / debidas.length) * 100),
    atrasadas: debidas
      .filter((a) => a.estado !== 'ejecutada')
      .map((a) => ({ codigo: a.codigo, nombre: a.nombre, mes: Math.max(...a.meses) }))
      .toSorted((a, b) => a.mes - b.mes || a.codigo.localeCompare(b.codigo)),
    vigentes: actividades.length,
    ejecutadasEnElAnio: actividades.filter((a) => a.estado === 'ejecutada').length,
  };
}
