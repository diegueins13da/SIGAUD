import { ErrorDeConflicto, ErrorDeNegocio, ErrorDeValidacion } from '../../comun/errores.js';
import type { RechazoPlan } from '../../dominio/plan.js';

/** Traduce el rechazo de una regla del dominio al error de negocio que ve la API (05 §2–3). */
export function lanzarRechazoPlan(rechazo: RechazoPlan): never {
  switch (rechazo.codigo) {
    case 'PLAN_BLOQUEADO':
      throw new ErrorDeNegocio(
        'PLAN_BLOQUEADO',
        'El plan está aprobado y bloqueado; los cambios se piden con una solicitud',
      );
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        `El plan está en estado ${rechazo.estadoActual}`,
        {
          estadoActual: rechazo.estadoActual,
        },
      );
    case 'ACTA_REQUERIDA':
      throw new ErrorDeNegocio('ACTA_REQUERIDA', 'Ingrese el número de acta del órgano aprobador');
    case 'MOTIVO_REQUERIDO':
      throw new ErrorDeNegocio('MOTIVO_REQUERIDO', 'Ingrese el motivo');
    case 'PLAN_VACIO':
      throw new ErrorDeNegocio('PLAN_VACIO', 'Cargue las actividades antes de aprobar el plan');
    case 'COBERTURA_RIESGO_INCOMPLETA':
      throw new ErrorDeNegocio(
        'COBERTURA_RIESGO_INCOMPLETA',
        'Hay unidades de riesgo obligatorio sin actividad ni justificación',
        { unidades: rechazo.unidades },
      );
    case 'FECHA_FUTURA':
      throw new ErrorDeValidacion({ enviadoEl: 'FECHA_FUTURA' });
  }
}
