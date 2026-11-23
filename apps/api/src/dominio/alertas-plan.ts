import { diasEntre } from '@sigaud/shared';

/**
 * Alertas de fechas del PAAR (RF-70): los trabajos que deberían empezar o ya se atrasaron, y el envío del plan al
 * ente de control. Son funciones puras sobre fechas `AAAA-MM-DD`; el servicio de alertas decide a quién se avisa.
 */

export type AlertaDeTrabajo = 'por_iniciar' | 'debe_estar_en_curso' | 'atrasado';

/** Un trabajo que todavía no empezó (planificado o reprogramado) se alerta según sus meses del cronograma. */
export function alertaDeTrabajo(datos: {
  readonly anio: number;
  /** Meses de 1 a 12 en que se planificó. */
  readonly meses: readonly number[];
  readonly estado: string;
  readonly hoy: string;
  /** Con cuántos días de anticipación se avisa que está por empezar. */
  readonly diasPorVencer: number;
}): { alerta: AlertaDeTrabajo; dias: number; mes: number } | null {
  if (datos.estado !== 'planificada' && datos.estado !== 'reprogramada') return null;
  if (datos.meses.length === 0) return null;
  const primero = Math.min(...datos.meses);
  const ultimo = Math.max(...datos.meses);
  const dosDigitos = (n: number): string => String(n).padStart(2, '0');
  const inicio = `${String(datos.anio)}-${dosDigitos(primero)}-01`;
  const fin = new Date(Date.UTC(datos.anio, ultimo, 0)).toISOString().slice(0, 10);

  if (diasEntre(fin, datos.hoy) > 0) {
    return { alerta: 'atrasado', dias: diasEntre(fin, datos.hoy), mes: ultimo };
  }
  const faltan = diasEntre(datos.hoy, inicio);
  if (faltan > 0 && faltan <= datos.diasPorVencer) {
    return { alerta: 'por_iniciar', dias: faltan, mes: primero };
  }
  if (faltan <= 0) {
    return { alerta: 'debe_estar_en_curso', dias: Math.max(0, -faltan), mes: primero };
  }
  return null;
}

export type AlertaDeEnvio = 'por_vencer' | 'vencido';

/** El plan que todavía no se envió al ente de control se alerta frente a su fecha límite (`AAAA-MM-DD`). */
export function alertaDeEnvioDelPlan(datos: {
  readonly estado: string;
  readonly fechaLimite: string | undefined;
  readonly hoy: string;
  readonly diasPorVencer: number;
}): { alerta: AlertaDeEnvio; dias: number } | null {
  if (datos.estado === 'enviado' || datos.fechaLimite === undefined) return null;
  const faltan = diasEntre(datos.hoy, datos.fechaLimite);
  if (faltan < 0) return { alerta: 'vencido', dias: -faltan };
  if (faltan <= datos.diasPorVencer) return { alerta: 'por_vencer', dias: faltan };
  return null;
}
