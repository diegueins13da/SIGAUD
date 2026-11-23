/**
 * Reglas puras de los respaldos de la base de datos (RNF-04, 10 §6): cuándo toca el automático, cómo se nombran los
 * archivos y cuáles se conservan. No tocan el disco ni la base: el servicio las usa.
 */

/** Cuántas veces se intenta el respaldo automático de un mismo día antes de rendirse y avisar. */
export const MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA = 3;

/** Un respaldo «en curso» más viejo que esto se da por interrumpido (el servicio se reinició a la mitad). */
export const MINUTOS_PARA_DAR_POR_INTERRUMPIDO = 180;

export interface EstadoDelDia {
  /** Hora local actual, `HH:MM`. */
  readonly horaActual: string;
  /** Hora configurada, `HH:MM`. */
  readonly horaConfigurada: string;
  /** Ya hay un respaldo automático correcto hoy. */
  readonly hayCorrectoHoy: boolean;
  /** Cuántos automáticos se intentaron hoy (correctos o no). */
  readonly intentosHoy: number;
}

/**
 * ¿Toca hacer ahora el respaldo automático? Una vez pasada la hora configurada, hasta que haya uno correcto o se
 * agoten los intentos del día. Así, si el servicio estaba apagado a esa hora, el respaldo sale en cuanto vuelve.
 */
export function tocaRespaldoAutomatico(estado: EstadoDelDia): boolean {
  if (estado.hayCorrectoHoy) return false;
  if (estado.intentosHoy >= MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA) return false;
  return estado.horaActual >= estado.horaConfigurada;
}

/** El último intento del día falló y ya no habrá otro: hay que avisar al Administrador. */
export function seAgotaronLosIntentos(intentosHoy: number): boolean {
  return intentosHoy >= MAXIMO_INTENTOS_AUTOMATICOS_POR_DIA;
}

const dosDigitos = (numero: number): string => String(numero).padStart(2, '0');

/** `sigaud-20261123T060000Z.dump`: ordenable por nombre; `.cifrado` si va cifrado. */
export function nombreArchivoRespaldo(instante: Date, cifrado: boolean): string {
  const marca =
    `${instante.getUTCFullYear()}${dosDigitos(instante.getUTCMonth() + 1)}${dosDigitos(instante.getUTCDate())}` +
    `T${dosDigitos(instante.getUTCHours())}${dosDigitos(instante.getUTCMinutes())}${dosDigitos(instante.getUTCSeconds())}Z`;
  return `sigaud-${marca}.dump${cifrado ? '.cifrado' : ''}`;
}

/** El archivo con la copia (cifrada) de la configuración que acompaña a un respaldo cifrado. */
export function nombreArchivoConfiguracion(archivoRespaldo: string): string {
  return `${archivoRespaldo}.configuracion`;
}

/** Los nombres que la herramienta de restauración y la retención aceptan: ni rutas ni sorpresas. */
export function esNombreDeRespaldoValido(nombre: string): boolean {
  return /^sigaud-\d{8}T\d{6}Z\.dump(\.cifrado)?$/.test(nombre);
}

export interface RespaldoConservable {
  readonly id: string;
  /** Día del respaldo en la zona horaria de la cooperativa, `AAAA-MM-DD`. */
  readonly fecha: string;
  /** Para desempatar dentro de un mismo día: gana el más reciente. */
  readonly iniciadoEn: Date;
}

/**
 * Qué respaldos se conservan: el más reciente de cada uno de los `diarios` días más recientes y, además, el más
 * reciente de cada uno de los `mensuales` meses más recientes. Todo lo demás se puede borrar. El respaldo más nuevo
 * siempre se conserva.
 */
export function respaldosAConservar(
  respaldos: readonly RespaldoConservable[],
  diarios: number,
  mensuales: number,
): ReadonlySet<string> {
  const masRecientesPrimero = [...respaldos].sort(
    (a, b) => b.iniciadoEn.getTime() - a.iniciadoEn.getTime(),
  );
  const conservar = new Set<string>();

  const porDia = new Map<string, string>();
  for (const respaldo of masRecientesPrimero) {
    if (!porDia.has(respaldo.fecha)) porDia.set(respaldo.fecha, respaldo.id);
  }
  // Los días y meses se ordenan como texto `AAAA-MM-DD`, que coincide con el orden cronológico.
  const dias = [...porDia.keys()].sort().reverse();
  for (const dia of dias.slice(0, Math.max(1, diarios))) {
    const id = porDia.get(dia);
    if (id !== undefined) conservar.add(id);
  }

  const porMes = new Map<string, string>();
  for (const respaldo of masRecientesPrimero) {
    const mes = respaldo.fecha.slice(0, 7);
    if (!porMes.has(mes)) porMes.set(mes, respaldo.id);
  }
  const meses = [...porMes.keys()].sort().reverse();
  for (const mes of meses.slice(0, Math.max(0, mensuales))) {
    const id = porMes.get(mes);
    if (id !== undefined) conservar.add(id);
  }
  return conservar;
}

export interface DatosDeConexion {
  readonly anfitrion: string;
  readonly puerto: string;
  readonly usuario: string;
  readonly contrasena: string | undefined;
  readonly baseDatos: string;
}

/**
 * Parte la URL de conexión (`postgresql://usuario:clave@servidor:5432/base`) para pasarla a `pg_dump` por argumentos
 * y variable de entorno: así la contraseña no aparece en la lista de procesos del servidor.
 */
export function datosDeConexion(url: string): DatosDeConexion {
  const analizada = new URL(url);
  if (analizada.protocol !== 'postgresql:' && analizada.protocol !== 'postgres:') {
    throw new Error('La URL de la base de datos debe empezar por postgresql://');
  }
  const baseDatos = decodeURIComponent(analizada.pathname.replace(/^\//, ''));
  if (baseDatos === '') throw new Error('La URL de la base de datos no indica la base');
  return {
    anfitrion: analizada.hostname === '' ? 'localhost' : analizada.hostname,
    puerto: analizada.port === '' ? '5432' : analizada.port,
    usuario: decodeURIComponent(analizada.username),
    contrasena: analizada.password === '' ? undefined : decodeURIComponent(analizada.password),
    baseDatos,
  };
}

/** Nombre de la base a la que se restaura sin tocar la que está en uso (10 §6). */
export function nombreBaseDeRestauracion(fecha: string): string {
  return `sigaud_restauracion_${fecha.replaceAll('-', '')}`;
}
