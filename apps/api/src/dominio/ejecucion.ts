import type { EstadoActividad, EstadoPlan } from '@sigaud/shared';

/**
 * Ciclo de ejecución de una actividad aprobada (F-02, RF-20):
 *
 *   planificada / reprogramada ──iniciar──▶ en_ejecucion            (lo inicia la Jefatura)
 *                              └─iniciar──▶ inicio_por_aprobar ─aprobar─▶ en_ejecucion   (lo inicia un Auditor)
 *                                                    └─devolver─▶ planificada
 *   en_ejecucion ──cerrar──▶ ejecutada ──reabrir──▶ en_ejecucion
 *   inicio_por_aprobar / en_ejecucion ──revertir inicio──▶ planificada
 *
 * Son funciones puras que devuelven el motivo del rechazo; el caso de uso decide cómo responder.
 */

export type RechazoEjecucion =
  /** El plan debe estar aprobado o enviado: en borrador no se ejecuta nada. */
  | { codigo: 'PLAN_NO_APROBADO'; estadoPlan: EstadoPlan }
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoActividad }
  | { codigo: 'INDEPENDENCIA_NO_DECLARADA' }
  /** La actividad tiene un cambio por aprobar (o es un alta aún sin aprobar). */
  | { codigo: 'CAMBIO_PENDIENTE' }
  /** Quien declaró la independencia no aprueba su propio programa. */
  | { codigo: 'VIOLACION_SEGREGACION' };

export type ResultadoEjecucion =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoEjecucion };

const PERMITIDO: ResultadoEjecucion = { permitido: true };
const rechazar = (rechazo: RechazoEjecucion): ResultadoEjecucion => ({ permitido: false, rechazo });

const planEjecutable = (estadoPlan: EstadoPlan): ResultadoEjecucion | undefined =>
  estadoPlan === 'borrador' ? rechazar({ codigo: 'PLAN_NO_APROBADO', estadoPlan }) : undefined;

const desdeEstados = (
  estadoPlan: EstadoPlan,
  estadoActual: EstadoActividad,
  validos: readonly EstadoActividad[],
): ResultadoEjecucion =>
  planEjecutable(estadoPlan) ??
  (validos.includes(estadoActual)
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual }));

export interface DatosInicio {
  readonly estadoPlan: EstadoPlan;
  readonly estadoActividad: EstadoActividad;
  /** `false` = «tengo un posible conflicto»: no se puede iniciar. */
  readonly independencia: boolean;
  readonly cambioPendiente: boolean;
}

export function puedeIniciarse(datos: DatosInicio): ResultadoEjecucion {
  const base = desdeEstados(datos.estadoPlan, datos.estadoActividad, [
    'planificada',
    'reprogramada',
  ]);
  if (!base.permitido) return base;
  if (datos.cambioPendiente) return rechazar({ codigo: 'CAMBIO_PENDIENTE' });
  if (!datos.independencia) return rechazar({ codigo: 'INDEPENDENCIA_NO_DECLARADA' });
  return PERMITIDO;
}

/** Lo que inicia la Jefatura no necesita aprobación; lo que inicia un Auditor espera a la Jefatura. */
export function estadoTrasIniciar(inicia: { apruebaProgramas: boolean }): EstadoActividad {
  return inicia.apruebaProgramas ? 'en_ejecucion' : 'inicio_por_aprobar';
}

export function puedeAprobarsePrograma(
  estadoPlan: EstadoPlan,
  estadoActividad: EstadoActividad,
  declaradaPor: string,
  aprobador: string,
): ResultadoEjecucion {
  const base = desdeEstados(estadoPlan, estadoActividad, ['inicio_por_aprobar']);
  if (!base.permitido) return base;
  return declaradaPor === aprobador ? rechazar({ codigo: 'VIOLACION_SEGREGACION' }) : PERMITIDO;
}

export function puedeDevolverseProgramaPor(
  estadoPlan: EstadoPlan,
  estadoActividad: EstadoActividad,
): ResultadoEjecucion {
  return desdeEstados(estadoPlan, estadoActividad, ['inicio_por_aprobar']);
}

export function puedeCerrarse(
  estadoPlan: EstadoPlan,
  estadoActividad: EstadoActividad,
): ResultadoEjecucion {
  return desdeEstados(estadoPlan, estadoActividad, ['en_ejecucion']);
}

export function puedeRevertirseInicio(
  estadoPlan: EstadoPlan,
  estadoActividad: EstadoActividad,
): ResultadoEjecucion {
  return desdeEstados(estadoPlan, estadoActividad, ['inicio_por_aprobar', 'en_ejecucion']);
}

export function puedeReabrirse(
  estadoPlan: EstadoPlan,
  estadoActividad: EstadoActividad,
): ResultadoEjecucion {
  return desdeEstados(estadoPlan, estadoActividad, ['ejecutada']);
}
