import { ESTADOS_HALLAZGO_CERRADO, type EstadoHallazgo } from './enumeraciones.js';

/**
 * Alerta de un hallazgo (RF-50): la etiqueta de seguimiento que se calcula con su estado y su fecha
 * compromiso. La usan la API (filtro y columna) y la interfaz.
 */
export const ALERTAS_HALLAZGO = [
  'sin_plan',
  'en_plazo',
  'por_vencer',
  'vencido',
  'cerrado',
] as const;
export type AlertaHallazgo = (typeof ALERTAS_HALLAZGO)[number];

/** Estados en los que el área auditada todavía debe presentar (o corregir) su plan. */
export const ESTADOS_HALLAZGO_SIN_PLAN = ['esperando_respuesta', 'plan_devuelto'] as const;

/** Estados con un plan aprobado y una fecha compromiso corriendo. */
export const ESTADOS_HALLAZGO_CON_PLAZO = [
  'en_curso',
  'evidencia_por_validar_auditor',
  'evidencia_por_aprobar_jefatura',
] as const;

const MILISEGUNDOS_POR_DIA = 86_400_000;

/** Días entre dos fechas `AAAA-MM-DD` (positivo si `hasta` es posterior a `desde`). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / MILISEGUNDOS_POR_DIA,
  );
}

/**
 * Alerta del hallazgo en `hoy`. Un estado intermedio (plan por aprobar, discrepancia, riesgo por aprobar)
 * no tiene alerta: espera una decisión, no corre un plazo. `por_vencer` incluye el día de hoy.
 */
export function alertaDeHallazgo(
  estado: EstadoHallazgo,
  fechaCompromiso: string | null,
  hoy: string,
  diasPorVencer: number,
): AlertaHallazgo | null {
  if ((ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado)) return 'cerrado';
  if ((ESTADOS_HALLAZGO_SIN_PLAN as readonly string[]).includes(estado)) return 'sin_plan';
  if (!(ESTADOS_HALLAZGO_CON_PLAZO as readonly string[]).includes(estado)) return null;
  if (fechaCompromiso === null) return null;
  const faltan = diasEntre(hoy, fechaCompromiso);
  if (faltan < 0) return 'vencido';
  return faltan <= diasPorVencer ? 'por_vencer' : 'en_plazo';
}
