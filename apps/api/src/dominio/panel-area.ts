import {
  ESTADOS_HALLAZGO_CERRADO,
  ESTADOS_HALLAZGO_SIN_PLAN,
  alertaDeHallazgo,
  diasEntre,
  type EstadoHallazgo,
  type HallazgoDelPanel,
  type RespuestaPanelArea,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import { calcularTablero } from './tablero.js';

const MAXIMO_EN_LISTA = 8;
const ORDEN_RIESGO: readonly RiesgoHallazgo[] = ['alto', 'medio', 'bajo'];

export interface HallazgoParaPanel {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly estado: EstadoHallazgo;
  readonly riesgo: RiesgoHallazgo;
  readonly cargoId: string;
  /** `AAAA-MM-DD`. */
  readonly fechaCompromiso: string | null;
  readonly cerradoEl: string | null;
  readonly cantidadReprogramaciones: number;
  /** Día en que se emitió el informe: desde ahí espera la respuesta del área. */
  readonly emitidoEl: string;
}

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

/**
 * El panel del Auditado (RF-80 acotado a su área): las cifras salen de `calcularTablero` y de la misma regla de
 * alertas que la lista de hallazgos, así que nunca discrepan. Es una función pura. Muestra lo que el área debe hacer
 * y cuándo, sin comparar con otras áreas.
 */
export function armarPanelArea(
  hallazgos: readonly HallazgoParaPanel[],
  parametros: { hoy: string; diasPorVencer: number },
  areas: readonly string[],
): RespuestaPanelArea {
  const { hoy, diasPorVencer } = parametros;
  const parte = calcularTablero(
    hallazgos.map((h) => ({
      estado: h.estado,
      riesgo: h.riesgo,
      cargoId: h.cargoId,
      fechaCompromiso: h.fechaCompromiso,
      cerradoEl: h.cerradoEl,
      creadoEl: h.emitidoEl,
      enEstadoDesde: null,
    })),
    parametros,
  );

  const abiertos = hallazgos.filter((h) => !esCerrado(h.estado));
  const comoFila = (h: HallazgoParaPanel): HallazgoDelPanel => ({
    id: h.id,
    codigo: h.codigo,
    titulo: h.titulo,
    riesgo: h.riesgo,
    estado: h.estado,
    fechaCompromiso: h.fechaCompromiso,
    diasRestantes: h.fechaCompromiso === null ? null : diasEntre(hoy, h.fechaCompromiso),
    alerta: alertaDeHallazgo(h.estado, h.fechaCompromiso, hoy, diasPorVencer),
  });

  const porEstado = new Map<EstadoHallazgo, number>();
  for (const h of abiertos) porEstado.set(h.estado, (porEstado.get(h.estado) ?? 0) + 1);

  const proximos = abiertos
    .filter((h) => h.fechaCompromiso !== null)
    .toSorted(
      (a, b) =>
        (a.fechaCompromiso ?? '').localeCompare(b.fechaCompromiso ?? '') ||
        a.codigo.localeCompare(b.codigo),
    )
    .slice(0, MAXIMO_EN_LISTA)
    .map(comoFila);

  const porResponder = abiertos
    .filter((h) => (ESTADOS_HALLAZGO_SIN_PLAN as readonly string[]).includes(h.estado))
    .toSorted((a, b) => a.emitidoEl.localeCompare(b.emitidoEl) || a.codigo.localeCompare(b.codigo))
    .slice(0, MAXIMO_EN_LISTA)
    .map((h) => ({ ...comoFila(h), diasEsperando: Math.max(0, diasEntre(h.emitidoEl, hoy)) }));

  const completados = hallazgos.filter((h) => h.estado === 'completado');
  const aTiempo = completados.filter(
    (h) => h.cerradoEl !== null && h.fechaCompromiso !== null && h.cerradoEl <= h.fechaCompromiso,
  ).length;
  const reprogramados = hallazgos.filter((h) => h.cantidadReprogramaciones > 0);

  return {
    areas: [...areas],
    conteos: parte.conteos,
    porEstado: [...porEstado.entries()]
      .map(([estado, cantidad]) => ({ estado, cantidad }))
      .toSorted((a, b) => b.cantidad - a.cantidad || a.estado.localeCompare(b.estado)),
    porRiesgo: ORDEN_RIESGO.map((riesgo) => ({
      riesgo,
      cantidad: abiertos.filter((h) => h.riesgo === riesgo).length,
    })),
    proximos,
    porResponder,
    cumplimiento: {
      completados: completados.length,
      aTiempo,
      porcentaje:
        completados.length === 0 ? null : Math.round((aTiempo / completados.length) * 100),
    },
    reprogramaciones: {
      hallazgos: reprogramados.length,
      total: reprogramados.reduce((suma, h) => suma + h.cantidadReprogramaciones, 0),
    },
  };
}
