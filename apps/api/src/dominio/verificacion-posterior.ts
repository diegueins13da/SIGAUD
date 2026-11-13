import { diasEntre, type EstadoHallazgo, type ResultadoVerificacion } from '@sigaud/shared';

/**
 * Verificación posterior y reincidencia (RF-49, F-08, CA-08.1). Un hallazgo de riesgo alto cerrado como
 * completado se verifica pasados los días configurados (180 por defecto). El auditor dueño registra «implementación
 * confirmada» o «reincidente»; en este último caso nace un hallazgo nuevo, de riesgo alto, con el código
 * `<original>-R`, vinculado al original. Son funciones puras que devuelven el motivo del rechazo.
 */

export type RechazoVerificacion =
  /** El hallazgo no está completado, no tiene verificación programada o ya se verificó. */
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoHallazgo }
  /** Registra quien no es el auditor dueño del hallazgo. */
  | { codigo: 'NO_CORRESPONDE' }
  /** Una reincidencia exige lo encontrado. */
  | { codigo: 'MOTIVO_REQUERIDO' };

export type ResultadoRegistro =
  | { readonly permitido: true }
  | { readonly permitido: false; readonly rechazo: RechazoVerificacion };

const PERMITIDO: ResultadoRegistro = { permitido: true };
const rechazar = (rechazo: RechazoVerificacion): ResultadoRegistro => ({
  permitido: false,
  rechazo,
});

/**
 * ¿Puede registrarse el resultado? Solo el dueño, con el hallazgo completado y una verificación programada
 * sin resultado. Se puede registrar antes del vencimiento: la fecha solo ordena el trabajo del auditor.
 */
export function puedeRegistrarseVerificacion(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly verificacionPendiente: boolean;
  readonly actorEsDueno: boolean;
  readonly resultado: ResultadoVerificacion;
  readonly nota: string | undefined;
}): ResultadoRegistro {
  if (datos.estadoHallazgo !== 'completado' || !datos.verificacionPendiente) {
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estadoHallazgo });
  }
  if (!datos.actorEsDueno) return rechazar({ codigo: 'NO_CORRESPONDE' });
  if (datos.resultado === 'reincidente' && (datos.nota ?? '').trim() === '') {
    return rechazar({ codigo: 'MOTIVO_REQUERIDO' });
  }
  return PERMITIDO;
}

/** La verificación vence en `venceEl` (inclusive): desde ese día aparece como pendiente en la bandeja del auditor. */
export function estaVencidaLaVerificacion(venceEl: string, hoy: string): boolean {
  return diasEntre(venceEl, hoy) >= 0;
}

/**
 * Código del hallazgo de reincidencia: `<original>-R`; si ya existe (el original reincidió antes),
 * `<original>-R2`, `-R3`… El código es único y no se reutiliza.
 */
export function codigoDeReincidencia(codigoOriginal: string, usados: readonly string[]): string {
  const ocupados = new Set(usados);
  const primero = `${codigoOriginal}-R`;
  if (!ocupados.has(primero)) return primero;
  for (let n = 2; ; n++) {
    const candidato = `${primero}${String(n)}`;
    if (!ocupados.has(candidato)) return candidato;
  }
}
