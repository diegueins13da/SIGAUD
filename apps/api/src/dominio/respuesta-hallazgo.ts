import { diasEntre, type EstadoHallazgo, type RiesgoHallazgo } from '@sigaud/shared';

/**
 * Respuesta de la administración, plan de acción y discrepancia (F-05, RF-41 a RF-43, SoD-3, SoD-5).
 * Son funciones puras que devuelven el motivo del rechazo; el caso de uso decide cómo responder.
 */

export type RechazoRespuesta =
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoHallazgo }
  /** La fecha propuesta es de hoy o anterior. */
  | { codigo: 'FECHA_NO_FUTURA' };

export type ResultadoRespuesta =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoRespuesta };

const PERMITIDO: ResultadoRespuesta = { permitido: true };
const rechazar = (rechazo: RechazoRespuesta): ResultadoRespuesta => ({ permitido: false, rechazo });

/** El área responde cuando el hallazgo la espera, o cuando le devolvieron el plan (RF-41). */
export function puedeResponderse(estadoHallazgo: EstadoHallazgo): ResultadoRespuesta {
  return estadoHallazgo === 'esperando_respuesta' || estadoHallazgo === 'plan_devuelto'
    ? PERMITIDO
    : rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: estadoHallazgo });
}

/** La fecha propuesta debe ser posterior a hoy. */
export function validarFechaPropuesta(fechaPropuesta: string, hoy: string): ResultadoRespuesta {
  return diasEntre(hoy, fechaPropuesta) > 0 ? PERMITIDO : rechazar({ codigo: 'FECHA_NO_FUTURA' });
}

/** Días de plazo máximo según el riesgo del hallazgo (RF-42), tomados de la configuración. */
export function plazoMaximoEnDias(
  riesgo: RiesgoHallazgo,
  plazos: { readonly alto: number; readonly medio: number; readonly bajo: number },
): number {
  // eslint-disable-next-line security/detect-object-injection -- `riesgo` es una unión de tres valores tipados
  return plazos[riesgo];
}

/** Última fecha permitida sin aprobación de la Jefatura: la de la respuesta más el plazo máximo. */
export function fechaLimiteDelPlazo(fechaRespuesta: string, plazoDias: number): string {
  const limite = new Date(Date.parse(`${fechaRespuesta}T00:00:00Z`) + plazoDias * 86_400_000);
  return limite.toISOString().slice(0, 10);
}

/** `true` si la fecha propuesta supera el plazo máximo y pide, además, la aprobación de la Jefatura. */
export function excedePlazoMaximo(
  fechaPropuesta: string,
  fechaRespuesta: string,
  plazoDias: number,
): boolean {
  return diasEntre(fechaLimiteDelPlazo(fechaRespuesta, plazoDias), fechaPropuesta) > 0;
}

/** Quién revisa el plan en este momento: el auditor dueño o, después, la Jefatura. */
export type NivelDeRevision = 'auditor' | 'jefatura';

export function nivelDeRevision(estadoHallazgo: EstadoHallazgo): NivelDeRevision | null {
  if (estadoHallazgo === 'plan_por_aprobar_auditor') return 'auditor';
  if (estadoHallazgo === 'plan_por_aprobar_jefatura') return 'jefatura';
  return null;
}

export type RechazoRevision =
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoHallazgo }
  /** Revisa quien no corresponde al nivel (SoD-3): el auditor dueño, o la Jefatura en el 2.º nivel. */
  | { codigo: 'NO_CORRESPONDE' };

export type ResultadoRevision =
  | { readonly permitido: true; readonly nivel: NivelDeRevision }
  | { readonly permitido: false; readonly rechazo: RechazoRevision };

/**
 * ¿Puede esta persona aprobar o devolver el plan ahora? El 1.er nivel es solo del auditor dueño del hallazgo
 * (SoD-3); el 2.º, de la Jefatura. Si el dueño es la Jefatura, ella revisa el 1.er nivel (SoD-5).
 */
export function puedeRevisarPlan(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly actorEsDueno: boolean;
  readonly actorEsJefatura: boolean;
}): ResultadoRevision {
  const nivel = nivelDeRevision(datos.estadoHallazgo);
  if (nivel === null) {
    return {
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estadoHallazgo },
    };
  }
  const corresponde = nivel === 'auditor' ? datos.actorEsDueno : datos.actorEsJefatura;
  return corresponde
    ? { permitido: true, nivel }
    : { permitido: false, rechazo: { codigo: 'NO_CORRESPONDE' } };
}

/**
 * Qué pasa al aprobar. En el 1.er nivel, un plan que excede el plazo pasa a la Jefatura; si el dueño del
 * hallazgo es la propia Jefatura no hay un revisor superior y queda aprobado (SoD-5).
 */
export function resultadoDeAprobarPlan(datos: {
  readonly nivel: NivelDeRevision;
  readonly excedePlazo: boolean;
  readonly duenoEsJefatura: boolean;
}): 'aprobado' | 'pendiente_jefatura' {
  if (datos.nivel === 'jefatura') return 'aprobado';
  return datos.excedePlazo && !datos.duenoEsJefatura ? 'pendiente_jefatura' : 'aprobado';
}

/** Ante una discrepancia decide el auditor dueño: solo cuando el hallazgo está en `discrepancia`. */
export function puedeDecidirDiscrepancia(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly actorEsDueno: boolean;
}): ResultadoRevision {
  if (datos.estadoHallazgo !== 'discrepancia') {
    return {
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estadoHallazgo },
    };
  }
  return datos.actorEsDueno
    ? { permitido: true, nivel: 'auditor' }
    : { permitido: false, rechazo: { codigo: 'NO_CORRESPONDE' } };
}
