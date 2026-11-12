import type { EstadoHallazgo, EstadoRiesgoAsumido } from '@sigaud/shared';

/**
 * Riesgo asumido (RF-44, SoD-7): el área propone asumirlo, la Gerencia General lo aprueba o lo rechaza, y el
 * órgano aprobador toma conocimiento con el número de acta.
 *
 *   pendiente_gerencia ──aprobar──▶ aprobado ──conocer (acta)──▶ conocido     (el hallazgo queda `riesgo_asumido`)
 *                      └─rechazar (motivo)─▶ rechazado                          (el hallazgo vuelve a `plan_devuelto`)
 *
 * Son funciones puras que devuelven el motivo del rechazo; el caso de uso decide cómo responder.
 */

export type RechazoRiesgo =
  | { codigo: 'TRANSICION_INVALIDA'; estadoHallazgo: EstadoHallazgo }
  | { codigo: 'ACTA_REQUERIDA' }
  | { codigo: 'MOTIVO_REQUERIDO' };

export type ResultadoRiesgo =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoRiesgo };

const PERMITIDO: ResultadoRiesgo = { permitido: true };
const rechazar = (rechazo: RechazoRiesgo): ResultadoRiesgo => ({ permitido: false, rechazo });

const sinTexto = (texto: string | undefined): boolean => (texto ?? '').trim() === '';

/** La Gerencia decide mientras el hallazgo espera su resolución y la propuesta sigue pendiente. */
export function puedeDecidirseRiesgo(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly estadoRiesgo: EstadoRiesgoAsumido;
}): ResultadoRiesgo {
  return datos.estadoHallazgo === 'riesgo_por_aprobar_gerencia' &&
    datos.estadoRiesgo === 'pendiente_gerencia'
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoHallazgo: datos.estadoHallazgo });
}

/** Rechazar exige el motivo, que el área verá al recibir el hallazgo de vuelta. */
export function puedeRechazarseRiesgo(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly estadoRiesgo: EstadoRiesgoAsumido;
  readonly motivo: string | undefined;
}): ResultadoRiesgo {
  const base = puedeDecidirseRiesgo(datos);
  if (!base.permitido) return base;
  return sinTexto(datos.motivo) ? rechazar({ codigo: 'MOTIVO_REQUERIDO' }) : PERMITIDO;
}

/** El órgano aprobador toma conocimiento una sola vez, después de que la Gerencia aprobó, con el número de acta. */
export function puedeTomarseConocimiento(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly estadoRiesgo: EstadoRiesgoAsumido;
  readonly acta: string | undefined;
}): ResultadoRiesgo {
  if (datos.estadoHallazgo !== 'riesgo_asumido' || datos.estadoRiesgo !== 'aprobado') {
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoHallazgo: datos.estadoHallazgo });
  }
  return sinTexto(datos.acta) ? rechazar({ codigo: 'ACTA_REQUERIDA' }) : PERMITIDO;
}
