/**
 * Qué se avisa, y a quién, cuando pasa algo en un hallazgo que cambia lo que el área o el auditor deben hacer (RF-70,
 * RF-49). Cubre las decisiones que vuelven al área —plan aprobado o devuelto, discrepancia, riesgo asumido,
 * reprogramación, evidencias devueltas, reapertura y cierre—; lo que sube a un aprobador sale por la regla
 * `solicitud_aprobacion` (`AvisoAprobacionServicio`) y los cambios de un informe ya emitido por `AvisoResponsableServicio`.
 * Es una tabla pura: el servicio la consulta cada vez que registra un evento del hallazgo.
 */

export type DestinoDelAvisoDeHallazgo = 'area' | 'area_y_dueno';

export interface AvisoDeEventoDeHallazgo {
  readonly destino: DestinoDelAvisoDeHallazgo;
  readonly asunto: string;
  readonly mensaje: string;
}

export interface ContextoDelAviso {
  readonly codigo: string;
  readonly titulo: string;
  /** `AAAA-MM-DD`; `null` si el hallazgo todavía no tiene fecha compromiso. */
  readonly fechaCompromiso: string | null;
  readonly nombreActor: string;
}

const conFecha = (fecha: string | null): string =>
  fecha === null ? '' : ` Fecha compromiso: ${fecha}.`;

export function avisoPorEventoDeHallazgo(
  tipo: string,
  contexto: ContextoDelAviso,
): AvisoDeEventoDeHallazgo | null {
  const { codigo, titulo, nombreActor } = contexto;
  const caso = `Hallazgo ${codigo} (${titulo}).`;
  switch (tipo) {
    case 'plan_aprobado':
      return {
        destino: 'area',
        asunto: `Plan de acción aprobado: ${codigo}`,
        mensaje: `${caso} ${nombreActor} aprobó su plan de acción.${conFecha(contexto.fechaCompromiso)}`,
      };
    case 'plan_devuelto':
      return {
        destino: 'area',
        asunto: `Plan de acción devuelto: ${codigo}`,
        mensaje: `${caso} ${nombreActor} devolvió el plan de acción con observaciones. Revíselo en el hallazgo, corríjalo y vuelva a enviarlo.`,
      };
    case 'discrepancia_mantenida':
      return {
        destino: 'area',
        asunto: `Se mantiene el hallazgo: ${codigo}`,
        mensaje: `${caso} ${nombreActor} revisó su discrepancia y mantiene el hallazgo. Presente su plan de acción.`,
      };
    case 'descargo_aceptado':
      return {
        destino: 'area',
        asunto: `Descargo aceptado: ${codigo}`,
        mensaje: `${caso} ${nombreActor} aceptó su descargo: el hallazgo queda desestimado.`,
      };
    case 'riesgo_asumido_aprobado':
      return {
        destino: 'area_y_dueno',
        asunto: `Riesgo asumido aprobado: ${codigo}`,
        mensaje: `${caso} ${nombreActor} aprobó que la cooperativa asuma el riesgo. El hallazgo queda cerrado como riesgo asumido.`,
      };
    case 'riesgo_asumido_rechazado':
      return {
        destino: 'area_y_dueno',
        asunto: `Riesgo asumido rechazado: ${codigo}`,
        mensaje: `${caso} ${nombreActor} no aceptó asumir el riesgo. El área debe presentar un plan de acción.`,
      };
    case 'reprogramacion_aprobada':
      return {
        destino: 'area_y_dueno',
        asunto: `Reprogramación aprobada: ${codigo}`,
        mensaje: `${caso} ${nombreActor} aprobó la reprogramación.${conFecha(contexto.fechaCompromiso)}`,
      };
    case 'reprogramacion_rechazada':
      return {
        destino: 'area_y_dueno',
        asunto: `Reprogramación rechazada: ${codigo}`,
        mensaje: `${caso} ${nombreActor} rechazó la reprogramación; sigue vigente la fecha compromiso anterior.${conFecha(contexto.fechaCompromiso)}`,
      };
    case 'evidencias_devueltas':
      return {
        destino: 'area',
        asunto: `Evidencias devueltas: ${codigo}`,
        mensaje: `${caso} ${nombreActor} devolvió las evidencias con observaciones. Corríjalas y vuelva a enviarlas.`,
      };
    case 'reabierto':
      return {
        destino: 'area_y_dueno',
        asunto: `Hallazgo reabierto: ${codigo}`,
        mensaje: `${caso} ${nombreActor} reabrió el hallazgo.${conFecha(contexto.fechaCompromiso)}`,
      };
    case 'hallazgo_cerrado':
      return {
        destino: 'area_y_dueno',
        asunto: `Hallazgo cerrado: ${codigo}`,
        mensaje: `${caso} ${nombreActor} cerró el hallazgo como completado.`,
      };
    default:
      return null;
  }
}
