import { diasEntre } from '@sigaud/shared';
import { semaforoDe, type SemaforoIndicador } from './indicadores.js';

/**
 * Resumen mensual del PAAR (R3): cómo va el plan frente a lo que ya debía estar hecho, qué sigue en los próximos dos
 * meses y qué está esperando una decisión. Función pura: cada frase la produce una regla explícita sobre las cifras
 * y cita los códigos que la sustentan; si la regla no se cumple, la frase no aparece.
 */

/** Cuántos meses hacia adelante se miran los trabajos próximos (≈ 60 días). */
export const MESES_PROXIMOS = 2;

export interface ActividadParaReporte {
  readonly codigo: string;
  readonly nombre: string;
  readonly estado: string;
  readonly tipo: string;
  readonly meses: readonly number[];
  readonly noPlanificada: boolean;
}

export interface SolicitudPendiente {
  readonly tipo: string;
  readonly codigoActividad: string | null;
  readonly motivo: string;
  /** `AAAA-MM-DD`. */
  readonly solicitadaEl: string;
}

export interface UnidadObligatoria {
  readonly codigo: string;
  readonly nombre: string;
  readonly nivel: string;
  readonly justificada: boolean;
}

export interface ParametrosPaar {
  readonly hoy: string;
  readonly mes: number;
  /** Días que se tolera una solicitud sin resolver; el de la alerta «por vencer». */
  readonly diasDeEspera: number;
  readonly meta: { readonly meta: number; readonly operador: '>=' | '<=' } | null;
  /** Unidades de los niveles obligatorios que no tienen ningún trabajo en el plan. */
  readonly obligatoriasSinTrabajo: readonly UnidadObligatoria[];
}

export interface TrabajoDelReporte {
  readonly codigo: string;
  readonly nombre: string;
  readonly estado: string;
  /** Mes en que debía terminar (el último planificado). */
  readonly mesFin: number;
  readonly mesInicio: number;
}

export interface AnalisisPaar {
  readonly avance: {
    readonly planificadas: number;
    readonly ejecutadas: number;
    readonly porcentaje: number | null;
    readonly meta: number | null;
    readonly operador: '>=' | '<=' | null;
    readonly semaforo: SemaforoIndicador;
  };
  readonly vigentes: number;
  readonly ejecutadasEnElAnio: number;
  readonly noPlanificadas: number;
  readonly porEstado: { estado: string; cantidad: number }[];
  readonly atrasadas: (TrabajoDelReporte & { mesesDeAtraso: number })[];
  readonly delMes: TrabajoDelReporte[];
  readonly proximas: TrabajoDelReporte[];
  readonly solicitudes: (SolicitudPendiente & { diasEsperando: number })[];
  readonly obligatoriasSinTrabajo: UnidadObligatoria[];
  readonly resumen: string[];
  readonly conclusiones: string[];
  readonly recomendaciones: string[];
}

const plural = (cantidad: number, singular: string, plural: string): string =>
  `${String(cantidad)} ${cantidad === 1 ? singular : plural}`;

const listar = (codigos: readonly string[], maximo = 6): string => {
  const mostrados = codigos.slice(0, maximo);
  const resto = codigos.length - mostrados.length;
  return resto > 0 ? `${mostrados.join(', ')} y ${String(resto)} más` : mostrados.join(', ');
};

const ESTADOS_TERMINALES = ['ejecutada', 'cancelada'];

const aTrabajo = (actividad: ActividadParaReporte): TrabajoDelReporte => ({
  codigo: actividad.codigo,
  nombre: actividad.nombre,
  estado: actividad.estado,
  mesFin: Math.max(...actividad.meses),
  mesInicio: Math.min(...actividad.meses),
});

const porCodigo = (a: { codigo: string }, b: { codigo: string }): number =>
  a.codigo.localeCompare(b.codigo);

export function analizarPaar(
  actividades: readonly ActividadParaReporte[],
  solicitudes: readonly SolicitudPendiente[],
  parametros: ParametrosPaar,
): AnalisisPaar {
  const { hoy, mes, diasDeEspera } = parametros;
  const conMeses = actividades.filter((actividad) => actividad.meses.length > 0);
  const debidas = conMeses.filter((actividad) => Math.max(...actividad.meses) <= mes);
  const ejecutadas = debidas.filter((actividad) => actividad.estado === 'ejecutada');
  const porcentaje =
    debidas.length === 0 ? null : Math.round((ejecutadas.length / debidas.length) * 100);
  const semaforo = semaforoDe(
    porcentaje,
    parametros.meta?.meta ?? null,
    parametros.meta?.operador ?? null,
  );

  const atrasadas = debidas
    .filter((actividad) => actividad.estado !== 'ejecutada')
    .map((actividad) => ({
      ...aTrabajo(actividad),
      mesesDeAtraso: mes - Math.max(...actividad.meses),
    }))
    .sort((a, b) => b.mesesDeAtraso - a.mesesDeAtraso || porCodigo(a, b));
  const delMes = conMeses
    .filter((actividad) => actividad.meses.includes(mes))
    .filter((actividad) => !ESTADOS_TERMINALES.includes(actividad.estado))
    .map(aTrabajo)
    .sort(porCodigo);
  const proximas = conMeses
    .filter((actividad) => {
      const inicio = Math.min(...actividad.meses);
      return inicio > mes && inicio <= mes + MESES_PROXIMOS;
    })
    .filter((actividad) => !ESTADOS_TERMINALES.includes(actividad.estado))
    .map(aTrabajo)
    .sort((a, b) => a.mesInicio - b.mesInicio || porCodigo(a, b));

  const solicitudesPendientes = solicitudes
    .map((solicitud) => ({
      ...solicitud,
      diasEsperando: Math.max(0, diasEntre(solicitud.solicitadaEl, hoy)),
    }))
    .sort((a, b) => b.diasEsperando - a.diasEsperando);
  const sinResolver = solicitudesPendientes.filter(
    (solicitud) => solicitud.diasEsperando >= diasDeEspera,
  );

  const porEstado = [...new Set(actividades.map((actividad) => actividad.estado))]
    .map((estado) => ({
      estado,
      cantidad: actividades.filter((actividad) => actividad.estado === estado).length,
    }))
    .sort((a, b) => b.cantidad - a.cantidad || a.estado.localeCompare(b.estado));
  const noPlanificadas = actividades.filter((actividad) => actividad.noPlanificada).length;
  const sinJustificar = parametros.obligatoriasSinTrabajo.filter((unidad) => !unidad.justificada);

  // ───── Resumen y conclusiones: una regla por frase ─────
  const resumen: string[] = [];
  const conclusiones: string[] = [];
  const recomendaciones: string[] = [];

  if (actividades.length === 0) {
    resumen.push('El plan no tiene trabajos vigentes.');
  } else {
    resumen.push(
      debidas.length === 0
        ? 'Todavía ningún trabajo debía estar terminado a esta fecha.'
        : `A esta fecha ${plural(ejecutadas.length, 'trabajo está ejecutado', 'trabajos están ejecutados')} de ${String(debidas.length)} que ya debían estar terminados (${String(porcentaje ?? 0)} %).`,
    );
    resumen.push(
      `Hay ${plural(delMes.length, 'trabajo', 'trabajos')} para este mes y ${plural(proximas.length, 'trabajo', 'trabajos')} que empiezan en los próximos ${String(MESES_PROXIMOS)} meses.`,
    );
  }

  if (porcentaje !== null && semaforo === 'rojo') {
    conclusiones.push(
      `El avance a la fecha (${String(porcentaje)} %) está por debajo de la meta de la cooperativa.`,
    );
  } else if (porcentaje !== null && semaforo === 'amarillo') {
    conclusiones.push(
      `El avance a la fecha (${String(porcentaje)} %) está cerca de la meta de la cooperativa, pero todavía no la alcanza.`,
    );
  }
  if (atrasadas.length > 0) {
    conclusiones.push(
      `${plural(atrasadas.length, 'trabajo debía estar terminado y no lo está', 'trabajos debían estar terminados y no lo están')} (${listar(atrasadas.map((trabajo) => trabajo.codigo))}); el más atrasado lleva ${plural(atrasadas[0]?.mesesDeAtraso ?? 0, 'mes', 'meses')}.`,
    );
    recomendaciones.push(
      `Decidir para ${listar(atrasadas.map((trabajo) => trabajo.codigo))} si se refuerza el equipo o se reprograma con una solicitud de cambio.`,
    );
  }
  if (sinResolver.length > 0) {
    conclusiones.push(
      `${plural(sinResolver.length, 'solicitud de cambio lleva', 'solicitudes de cambio llevan')} ${String(diasDeEspera)} días o más sin resolverse; la más antigua, ${String(sinResolver[0]?.diasEsperando ?? 0)} días.`,
    );
    recomendaciones.push(
      'Resolver las solicitudes de cambio pendientes, empezando por las más antiguas.',
    );
  }
  if (sinJustificar.length > 0) {
    conclusiones.push(
      `${plural(sinJustificar.length, 'unidad de programación obligatoria no tiene', 'unidades de programación obligatoria no tienen')} ningún trabajo ni justificación (${listar(sinJustificar.map((unidad) => unidad.codigo))}).`,
    );
    recomendaciones.push(
      'Programar un trabajo para esas unidades o registrar por escrito por qué quedan fuera del año.',
    );
  }
  if (conclusiones.length === 0 && actividades.length > 0) {
    conclusiones.push(
      'No se detectaron desviaciones: ninguna de las reglas del análisis se activó.',
    );
  }

  return {
    avance: {
      planificadas: debidas.length,
      ejecutadas: ejecutadas.length,
      porcentaje,
      meta: parametros.meta?.meta ?? null,
      operador: parametros.meta?.operador ?? null,
      semaforo,
    },
    vigentes: actividades.length,
    ejecutadasEnElAnio: actividades.filter((actividad) => actividad.estado === 'ejecutada').length,
    noPlanificadas,
    porEstado,
    atrasadas,
    delMes,
    proximas,
    solicitudes: solicitudesPendientes,
    obligatoriasSinTrabajo: [...parametros.obligatoriasSinTrabajo],
    resumen,
    conclusiones,
    recomendaciones,
  };
}
