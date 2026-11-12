import { diasEntre, type EstadoHallazgo, type NivelReprogramacion } from '@sigaud/shared';

/**
 * Reprogramación escalonada de la fecha compromiso (RF-48, F-07, CA-07.*). El área pide una fecha nueva con
 * su justificación y la aprueba quien corresponde según cuántas reprogramaciones lleva ya:
 *
 *   0 previas → el auditor dueño · 1 previa → la Jefatura · 2 o más → la Gerencia General
 *
 * Si el dueño del hallazgo es la propia Jefatura, ella aprueba la 1.ª y la 2.ª (Q-08, SoD-5). La fecha
 * original se conserva siempre. Son funciones puras que devuelven el motivo del rechazo.
 */

export type RechazoReprogramacion =
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoHallazgo }
  /** Ya hay una solicitud sin resolver para este hallazgo. */
  | { codigo: 'REPROGRAMACION_PENDIENTE' }
  /** La fecha nueva es de hoy o anterior. */
  | { codigo: 'FECHA_NO_FUTURA' }
  /** La fecha nueva no es posterior a la fecha compromiso vigente: no sería una reprogramación. */
  | { codigo: 'FECHA_NO_POSTERIOR' }
  /** Decide quien no corresponde al nivel de esta solicitud. */
  | { codigo: 'NO_CORRESPONDE' };

export type ResultadoReprogramacion =
  | { readonly permitido: true }
  | { readonly permitido: false; readonly rechazo: RechazoReprogramacion };

const PERMITIDO: ResultadoReprogramacion = { permitido: true };
const rechazar = (rechazo: RechazoReprogramacion): ResultadoReprogramacion => ({
  permitido: false,
  rechazo,
});

/** Quién aprobará la siguiente reprogramación, según cuántas se aprobaron ya (RF-48). */
export function nivelDeReprogramacion(reprogramacionesPrevias: number): NivelReprogramacion {
  if (reprogramacionesPrevias <= 0) return 'auditor';
  return reprogramacionesPrevias === 1 ? 'jefatura' : 'gerencia';
}

/** Se solicita con el plan aprobado y corriendo (hallazgo en curso) y sin otra solicitud pendiente. */
export function puedeSolicitarseReprogramacion(datos: {
  readonly estadoHallazgo: EstadoHallazgo;
  readonly hayPendiente: boolean;
}): ResultadoReprogramacion {
  if (datos.estadoHallazgo !== 'en_curso') {
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estadoHallazgo });
  }
  return datos.hayPendiente ? rechazar({ codigo: 'REPROGRAMACION_PENDIENTE' }) : PERMITIDO;
}

/** La fecha nueva debe ser posterior a hoy y a la fecha compromiso vigente. Fechas `AAAA-MM-DD`. */
export function validarFechaNueva(datos: {
  readonly fechaNueva: string;
  readonly fechaCompromiso: string | null;
  readonly hoy: string;
}): ResultadoReprogramacion {
  if (diasEntre(datos.hoy, datos.fechaNueva) <= 0) return rechazar({ codigo: 'FECHA_NO_FUTURA' });
  if (datos.fechaCompromiso !== null && diasEntre(datos.fechaCompromiso, datos.fechaNueva) <= 0) {
    return rechazar({ codigo: 'FECHA_NO_POSTERIOR' });
  }
  return PERMITIDO;
}

/**
 * ¿Puede esta persona aprobar o rechazar la solicitud? Solo quien corresponde a su nivel: el auditor dueño
 * del hallazgo, la Jefatura o la Gerencia General (CA-07.1: otro rol recibe 403).
 */
export function puedeDecidirseReprogramacion(datos: {
  readonly nivel: NivelReprogramacion;
  readonly actorEsDueno: boolean;
  readonly rolActor: string;
}): ResultadoReprogramacion {
  const corresponde =
    datos.nivel === 'auditor'
      ? datos.actorEsDueno
      : datos.nivel === 'jefatura'
        ? datos.rolActor === 'jefatura_auditoria'
        : datos.rolActor === 'gerencia';
  return corresponde ? PERMITIDO : rechazar({ codigo: 'NO_CORRESPONDE' });
}
