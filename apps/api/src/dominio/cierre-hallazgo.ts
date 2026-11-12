import type { EstadoHallazgo, RiesgoHallazgo } from '@sigaud/shared';

/**
 * Revisión de evidencias y cierre en dos niveles (RF-47, F-06, SoD-4, SoD-5):
 *
 *   evidencia_por_validar_auditor ──validar (auditor dueño)──▶ completado                      (riesgo medio o bajo)
 *                                 └─validar─▶ evidencia_por_aprobar_jefatura ─aprobar (Jefatura)─▶ completado   (riesgo alto)
 *   cualquiera de los dos niveles ──devolver (nota)──▶ en_curso   (el entregable queda «devuelto»)
 *   completado ──reabrir (auditor dueño, motivo)──▶ en_curso
 *
 * Si el dueño del hallazgo es la propia Jefatura no hay un revisor superior: ella valida y cierra (SoD-5).
 * Son funciones puras que devuelven el motivo del rechazo; el caso de uso decide cómo responder.
 */

export type NivelDeCierre = 'auditor' | 'jefatura';

export type RechazoCierre =
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoHallazgo }
  /** Revisa quien no corresponde al nivel (SoD-4): el auditor dueño en el 1.er nivel, la Jefatura en el 2.º. */
  | { codigo: 'NO_CORRESPONDE' };

export type ResultadoCierre =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoCierre };

const PERMITIDO: ResultadoCierre = { permitido: true };
const rechazar = (rechazo: RechazoCierre): ResultadoCierre => ({ permitido: false, rechazo });

/** El estado del hallazgo en el que cada nivel actúa. */
const ESTADO_POR_NIVEL: Readonly<Record<NivelDeCierre, EstadoHallazgo>> = {
  auditor: 'evidencia_por_validar_auditor',
  jefatura: 'evidencia_por_aprobar_jefatura',
};

/**
 * ¿Puede esta persona revisar las evidencias en este `nivel`? Solo cuando el hallazgo espera ese nivel; el
 * 1.er nivel es del auditor dueño y el 2.º, de la Jefatura.
 */
export function puedeRevisarEvidencias(datos: {
  readonly nivel: NivelDeCierre;
  readonly estadoHallazgo: EstadoHallazgo;
  readonly actorEsDueno: boolean;
  readonly actorEsJefatura: boolean;
}): ResultadoCierre {
  if (datos.estadoHallazgo !== ESTADO_POR_NIVEL[datos.nivel]) {
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estadoHallazgo });
  }
  const corresponde = datos.nivel === 'auditor' ? datos.actorEsDueno : datos.actorEsJefatura;
  return corresponde ? PERMITIDO : rechazar({ codigo: 'NO_CORRESPONDE' });
}

/**
 * Qué pasa al validar. En el 1.er nivel, un hallazgo de riesgo alto pasa a la Jefatura (SoD-4); si el dueño
 * es la propia Jefatura, o el riesgo es medio o bajo, queda cerrado.
 */
export function resultadoDeValidar(datos: {
  readonly nivel: NivelDeCierre;
  readonly riesgo: RiesgoHallazgo;
  readonly duenoEsJefatura: boolean;
}): 'cerrado' | 'pendiente_jefatura' {
  if (datos.nivel === 'jefatura') return 'cerrado';
  return datos.riesgo === 'alto' && !datos.duenoEsJefatura ? 'pendiente_jefatura' : 'cerrado';
}

/** Un hallazgo cerrado por error lo reabre su dueño, mientras no tenga una verificación posterior hecha. */
export function puedeReabrirse(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly actorEsDueno: boolean;
  readonly verificacionRegistrada: boolean;
}): ResultadoCierre {
  if (datos.estadoHallazgo !== 'completado' || datos.verificacionRegistrada) {
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estadoHallazgo });
  }
  return datos.actorEsDueno ? PERMITIDO : rechazar({ codigo: 'NO_CORRESPONDE' });
}

/**
 * La verificación posterior se programa solo para los hallazgos de riesgo alto que se cierran como
 * completados (RF-49).
 */
export function requiereVerificacionPosterior(riesgo: RiesgoHallazgo): boolean {
  return riesgo === 'alto';
}
