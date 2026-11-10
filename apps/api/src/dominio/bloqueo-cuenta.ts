/** Cinco intentos fallidos en 15 minutos bloquean la cuenta durante 15 minutos (08 §1, RF-04). */
export const MAXIMO_INTENTOS_FALLIDOS = 5;
export const VENTANA_INTENTOS_MINUTOS = 15;
export const DURACION_BLOQUEO_MINUTOS = 15;

export interface EstadoIntentos {
  readonly intentosFallidos: number;
  readonly ultimoIntentoFallidoEn: Date | null;
  readonly bloqueadoHasta: Date | null;
}

export const SIN_INTENTOS_FALLIDOS: EstadoIntentos = {
  intentosFallidos: 0,
  ultimoIntentoFallidoEn: null,
  bloqueadoHasta: null,
};

const MILISEGUNDOS_POR_MINUTO = 60_000;

export function estaBloqueada(estado: EstadoIntentos, ahora: Date): boolean {
  return estado.bloqueadoHasta !== null && estado.bloqueadoHasta.getTime() > ahora.getTime();
}

export interface ResultadoIntentoFallido {
  readonly estado: EstadoIntentos;
  /** Verdadero si, tras este intento, la cuenta quedó bloqueada. */
  readonly bloqueada: boolean;
  /** Verdadero solo en el intento que provocó el bloqueo (para registrarlo una vez en la bitácora). */
  readonly reciénBloqueada: boolean;
}

/**
 * Calcula el estado tras un intento fallido. La cuenta de un intento viejo (fuera de la ventana de
 * 15 minutos) o de un bloqueo ya vencido se reinicia antes de contar el nuevo fallo.
 */
export function registrarIntentoFallido(
  estado: EstadoIntentos,
  ahora: Date,
): ResultadoIntentoFallido {
  if (estaBloqueada(estado, ahora)) {
    return { estado, bloqueada: true, reciénBloqueada: false };
  }

  const ultimo = estado.ultimoIntentoFallidoEn;
  const dentroDeLaVentana =
    ultimo !== null &&
    ahora.getTime() - ultimo.getTime() < VENTANA_INTENTOS_MINUTOS * MILISEGUNDOS_POR_MINUTO;
  const previos = dentroDeLaVentana && estado.bloqueadoHasta === null ? estado.intentosFallidos : 0;

  const intentosFallidos = previos + 1;
  const bloqueada = intentosFallidos >= MAXIMO_INTENTOS_FALLIDOS;
  return {
    estado: {
      intentosFallidos,
      ultimoIntentoFallidoEn: ahora,
      bloqueadoHasta: bloqueada
        ? new Date(ahora.getTime() + DURACION_BLOQUEO_MINUTOS * MILISEGUNDOS_POR_MINUTO)
        : null,
    },
    bloqueada,
    reciénBloqueada: bloqueada,
  };
}
