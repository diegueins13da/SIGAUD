import type { Actor } from '../comun/actor.js';

/**
 * Reglas de propiedad (Q-09, Q-10): el auditor ve todo el contenido de auditoría, pero solo modifica
 * lo que le pertenece. El **dueño** de un informe es quien lo creó; el de un hallazgo, quien lo
 * levantó. Son funciones puras para que los casos de uso las apliquen sin acceder a la base de datos.
 */

export interface EntidadConDueno {
  /** Usuario que creó el informe o levantó el hallazgo; nulo si la entidad no tiene dueño registrado. */
  readonly duenoId: string | null;
}

export function esDueno(actor: Actor, entidad: EntidadConDueno): boolean {
  return entidad.duenoId !== null && entidad.duenoId === actor.usuarioId;
}

/**
 * La Jefatura es dueña de un trabajo propio. En ese caso no existe un revisor superior dentro del
 * equipo, por lo que el órgano aprobador toma conocimiento (SoD-5).
 */
export function jefaturaEsDueno(entidad: EntidadConDueno, jefaturaIds: readonly string[]): boolean {
  return entidad.duenoId !== null && jefaturaIds.includes(entidad.duenoId);
}
