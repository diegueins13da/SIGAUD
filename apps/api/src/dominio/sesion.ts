/** La sesión dura como máximo 12 horas, aunque haya actividad (08 §2). */
export const DURACION_ABSOLUTA_SESION_HORAS = 12;
/** Una acción sensible exige haber confirmado la identidad en los últimos 10 minutos (08 §3). */
export const VIGENCIA_REAUTENTICACION_MINUTOS = 10;
/** Una sesión que aún espera el código del doble factor caduca pronto. */
export const VIGENCIA_SESION_PARCIAL_MINUTOS = 10;
/** Para no escribir en la base de datos en cada petición, la actividad se actualiza como mucho cada minuto. */
export const INTERVALO_ACTUALIZACION_ACTIVIDAD_SEGUNDOS = 60;

const MILISEGUNDOS_POR_MINUTO = 60_000;

export interface DatosSesion {
  readonly expiraEn: Date;
  readonly ultimaActividadEn: Date;
  readonly requiereDobleFactor: boolean;
  readonly dobleFactorVerificadoEn: Date | null;
}

/**
 * - `activa`: puede usarse con normalidad.
 * - `parcial`: la contraseña fue correcta pero falta el doble factor; solo sirve para completarlo.
 * - `expirada_*`: debe eliminarse.
 */
export type EstadoSesion =
  'activa' | 'parcial' | 'expirada_por_inactividad' | 'expirada_por_duracion';

export function evaluarSesion(
  sesion: DatosSesion,
  ahora: Date,
  inactividadMinutos: number,
): EstadoSesion {
  if (sesion.expiraEn.getTime() <= ahora.getTime()) return 'expirada_por_duracion';

  const parcial = sesion.requiereDobleFactor && sesion.dobleFactorVerificadoEn === null;
  const limiteMinutos = parcial
    ? Math.min(inactividadMinutos, VIGENCIA_SESION_PARCIAL_MINUTOS)
    : inactividadMinutos;
  const inactiva =
    ahora.getTime() - sesion.ultimaActividadEn.getTime() >= limiteMinutos * MILISEGUNDOS_POR_MINUTO;
  if (inactiva) return 'expirada_por_inactividad';

  return parcial ? 'parcial' : 'activa';
}

export function reautenticacionVigente(reautenticadaEn: Date | null, ahora: Date): boolean {
  return (
    reautenticadaEn !== null &&
    ahora.getTime() - reautenticadaEn.getTime() <
      VIGENCIA_REAUTENTICACION_MINUTOS * MILISEGUNDOS_POR_MINUTO
  );
}

export function debeActualizarActividad(ultimaActividadEn: Date, ahora: Date): boolean {
  return (
    ahora.getTime() - ultimaActividadEn.getTime() >=
    INTERVALO_ACTUALIZACION_ACTIVIDAD_SEGUNDOS * 1000
  );
}

export function calcularExpiracionAbsoluta(creadaEn: Date): Date {
  return new Date(
    creadaEn.getTime() + DURACION_ABSOLUTA_SESION_HORAS * 60 * MILISEGUNDOS_POR_MINUTO,
  );
}
