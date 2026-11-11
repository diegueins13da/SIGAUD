import type { EstadoPlan, ResultadoCobertura } from '@sigaud/shared';

/**
 * Reglas del ciclo de vida del PAAR (02 §4.1):
 *
 *   Borrador ──(aprobar con acta)──▶ Aprobado ──(registrar envío)──▶ Enviado
 *      ▲                                │
 *      └──────(anular aprobación)───────┘
 *
 * Son funciones puras: devuelven el motivo del rechazo y no lanzan errores, de modo que el caso de uso
 * decide cómo responder y las pruebas no necesitan base de datos.
 */

export type RechazoPlan =
  | { codigo: 'PLAN_BLOQUEADO' }
  | { codigo: 'TRANSICION_INVALIDA'; estadoActual: EstadoPlan }
  | { codigo: 'ACTA_REQUERIDA' }
  | { codigo: 'MOTIVO_REQUERIDO' }
  | { codigo: 'PLAN_VACIO' }
  | { codigo: 'COBERTURA_RIESGO_INCOMPLETA'; unidades: ResultadoCobertura['sinJustificar'] }
  | { codigo: 'FECHA_FUTURA' };

export type ResultadoPlan =
  { readonly permitido: true } | { readonly permitido: false; readonly rechazo: RechazoPlan };

const PERMITIDO: ResultadoPlan = { permitido: true };
const rechazar = (rechazo: RechazoPlan): ResultadoPlan => ({ permitido: false, rechazo });

/** Solo un borrador se edita directamente; el aprobado cambia por solicitudes (F-03, AGENTS regla 4). */
export function puedeEditarse(estado: EstadoPlan): ResultadoPlan {
  return estado === 'borrador' ? PERMITIDO : rechazar({ codigo: 'PLAN_BLOQUEADO' });
}

/** Solo se elimina un borrador (también lo exige un trigger de la base de datos). */
export function puedeEliminarse(estado: EstadoPlan): ResultadoPlan {
  return puedeEditarse(estado);
}

export interface DatosAprobacion {
  readonly estado: EstadoPlan;
  /** Número de acta del órgano aprobador, tal como lo escribió la persona. */
  readonly acta: string;
  /** Actividades vigentes del plan (sin las eliminadas). */
  readonly cantidadActividades: number;
  readonly cobertura: ResultadoCobertura;
}

/**
 * Aprobar exige: un borrador, el número de acta, al menos una actividad y que toda unidad de los
 * niveles de riesgo obligatorios tenga actividad o una justificación escrita (RF-24, RF-25). El orden
 * de las comprobaciones es el del flujo F-01 para que el mensaje señale lo primero que falta.
 */
export function puedeAprobarse(datos: DatosAprobacion): ResultadoPlan {
  if (datos.estado !== 'borrador') {
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: datos.estado });
  }
  if (datos.acta.trim() === '') return rechazar({ codigo: 'ACTA_REQUERIDA' });
  if (datos.cantidadActividades === 0) return rechazar({ codigo: 'PLAN_VACIO' });
  if (datos.cobertura.sinJustificar.length > 0) {
    return rechazar({
      codigo: 'COBERTURA_RIESGO_INCOMPLETA',
      unidades: datos.cobertura.sinJustificar,
    });
  }
  return PERMITIDO;
}

/** Anular la aprobación devuelve el plan a borrador; solo si aún no se envió al ente de control. */
export function puedeAnularse(estado: EstadoPlan, motivo: string): ResultadoPlan {
  if (estado !== 'aprobado')
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: estado });
  if (motivo.trim() === '') return rechazar({ codigo: 'MOTIVO_REQUERIDO' });
  return PERMITIDO;
}

/** El envío se registra sobre un plan aprobado, con una fecha que no sea futura (fechas de negocio, 07 §3.8). */
export function puedeRegistrarseEnvio(
  estado: EstadoPlan,
  enviadoEl: Date,
  hoy: Date,
): ResultadoPlan {
  if (estado !== 'aprobado')
    return rechazar({ codigo: 'TRANSICION_INVALIDA', estadoActual: estado });
  if (enviadoEl.getTime() > hoy.getTime()) return rechazar({ codigo: 'FECHA_FUTURA' });
  return PERMITIDO;
}

/**
 * Fecha límite de envío al ente de control: el `dd/mm` configurado, del año **anterior** al del plan
 * (RF-95). Devuelve `undefined` si no hay fecha límite configurada.
 */
export function fechaLimiteDeEnvio(anioPlan: number, diaMes: string | null): Date | undefined {
  if (!diaMes) return undefined;
  const [dia, mes] = diaMes.split('/').map(Number);
  if (dia === undefined || mes === undefined) return undefined;
  return new Date(Date.UTC(anioPlan - 1, mes - 1, dia));
}

/** `true` si el envío se registró después de la fecha límite (se avisa, no se impide). */
export function envioFueraDePlazo(enviadoEl: Date, limite: Date | undefined): boolean {
  return limite !== undefined && enviadoEl.getTime() > limite.getTime();
}
