import { diasEntre } from '@sigaud/shared';

/**
 * Seguimiento de los informes (vista de informes del dashboard): cuáles llevan días sin salir y a quién le falta dar
 * el acuse de recibo. Son cuentas sobre fechas que ya se guardan; ninguna cifra se estima.
 */

export const ETAPAS_EN_PROCESO = ['borrador', 'en_revision', 'devuelto'] as const;
export type EtapaEnProceso = (typeof ETAPAS_EN_PROCESO)[number];

export interface InformeEnProceso {
  readonly estado: string;
  /** `AAAA-MM-DD` de la creación del informe. */
  readonly creadoEl: string;
}

export interface ResumenDeInformesEnProceso {
  readonly total: number;
  readonly masAntiguoDias: number;
  readonly porEtapa: { estado: EtapaEnProceso; cantidad: number; masAntiguoDias: number }[];
}

/** Informes que todavía no se emiten, con la edad desde que se crearon, por etapa. */
export function informesEnProceso(
  informes: readonly InformeEnProceso[],
  hoy: string,
): ResumenDeInformesEnProceso {
  const porEtapa = ETAPAS_EN_PROCESO.map((estado) => {
    const edades = informes
      .filter((informe) => informe.estado === estado)
      .map((informe) => Math.max(0, diasEntre(informe.creadoEl, hoy)));
    return { estado, cantidad: edades.length, masAntiguoDias: Math.max(0, ...edades) };
  }).filter((etapa) => etapa.cantidad > 0);
  return {
    total: porEtapa.reduce((suma, etapa) => suma + etapa.cantidad, 0),
    masAntiguoDias: Math.max(0, ...porEtapa.map((etapa) => etapa.masAntiguoDias)),
    porEtapa,
  };
}

export interface Distribucion {
  /** `AAAA-MM-DD` de la emisión del informe. */
  readonly emitidoEl: string;
  readonly acusado: boolean;
}

export interface ResumenDeAcuses {
  readonly total: number;
  readonly pendientes: number;
  /** Días que lleva esperando el acuse más antiguo; 0 si no hay pendientes. */
  readonly masAntiguoDias: number;
}

/** Cuántas distribuciones de informes emitidos siguen sin acuse de recibo y desde cuándo. */
export function acusesPendientes(
  distribuciones: readonly Distribucion[],
  hoy: string,
): ResumenDeAcuses {
  const pendientes = distribuciones.filter((fila) => !fila.acusado);
  return {
    total: distribuciones.length,
    pendientes: pendientes.length,
    masAntiguoDias: Math.max(0, ...pendientes.map((fila) => diasEntre(fila.emitidoEl, hoy))),
  };
}
