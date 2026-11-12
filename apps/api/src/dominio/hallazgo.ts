import type { EstadoHallazgo, EstadoInforme } from '@sigaud/shared';

/**
 * Reglas para cargar, editar y eliminar un hallazgo (RF-40, RF-51). Son funciones puras que devuelven el
 * motivo del rechazo; el caso de uso decide cómo responder. Las transiciones de estado del hallazgo
 * (respuesta, plan, cierre…) llegan con T-507 a T-512.
 */

export type RechazoHallazgo =
  /** El informe no está en un estado que admita el cambio (en revisión, o ya emitido). */
  | { codigo: 'TRANSICION_INVALIDA'; estadoInforme: EstadoInforme }
  /** Informe emitido y el responsable ya registró algo: ya no se toca (RF-51). */
  | { codigo: 'HALLAZGO_CON_ACTIVIDAD'; estadoHallazgo: EstadoHallazgo };

export type ResultadoHallazgo =
  | { readonly permitido: true; readonly avisarAlResponsable: boolean }
  | { readonly permitido: false; readonly rechazo: RechazoHallazgo };

/** Los hallazgos se cargan mientras el informe se prepara: borrador o devuelto (F-04, paso 2). */
export function puedeCargarseHallazgo(estadoInforme: EstadoInforme): ResultadoHallazgo {
  return estadoInforme === 'borrador' || estadoInforme === 'devuelto'
    ? { permitido: true, avisarAlResponsable: false }
    : { permitido: false, rechazo: { codigo: 'TRANSICION_INVALIDA', estadoInforme } };
}

/**
 * Editar o eliminar: libre mientras el informe se prepara; con el informe emitido, solo si el responsable
 * no registró nada (el hallazgo sigue esperando su respuesta) y entonces se le avisa. En revisión no se
 * toca: primero hay que retirar el envío.
 */
export function puedeModificarseHallazgo(datos: {
  readonly estadoInforme: EstadoInforme;
  readonly estadoHallazgo: EstadoHallazgo;
}): ResultadoHallazgo {
  const { estadoInforme, estadoHallazgo } = datos;
  if (estadoInforme === 'borrador' || estadoInforme === 'devuelto') {
    return { permitido: true, avisarAlResponsable: false };
  }
  if (estadoInforme === 'emitido') {
    return estadoHallazgo === 'esperando_respuesta'
      ? { permitido: true, avisarAlResponsable: true }
      : { permitido: false, rechazo: { codigo: 'HALLAZGO_CON_ACTIVIDAD', estadoHallazgo } };
  }
  return { permitido: false, rechazo: { codigo: 'TRANSICION_INVALIDA', estadoInforme } };
}

/** Código del hallazgo: el del informe y el siguiente número (`INF2027-1-3`). */
export function codigoDeHallazgo(codigoInforme: string, numero: number): string {
  return `${codigoInforme}-${String(numero)}`;
}

/** El siguiente número libre para un informe, a partir de los códigos que ya usó (eliminados incluidos). */
export function siguienteNumeroDeHallazgo(
  codigoInforme: string,
  codigosUsados: readonly string[],
): number {
  const prefijo = `${codigoInforme}-`;
  let mayor = 0;
  for (const codigo of codigosUsados) {
    if (!codigo.startsWith(prefijo)) continue;
    const resto = codigo.slice(prefijo.length);
    // Se ignoran los sufijos de reincidencia (`-R`) y cualquier otro formato.
    if (/^\d+$/.test(resto)) mayor = Math.max(mayor, Number.parseInt(resto, 10));
  }
  return mayor + 1;
}
