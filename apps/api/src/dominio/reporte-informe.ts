import {
  ESTADOS_HALLAZGO_CERRADO,
  RIESGOS_HALLAZGO,
  alertaDeHallazgo,
  diasEntre,
  type AlertaHallazgo,
  type EstadoHallazgo,
  type RiesgoHallazgo,
} from '@sigaud/shared';
import {
  ESTADOS_ESPERANDO_DECISION,
  cumplimientoDeFechas,
  semaforoDe,
  type SemaforoIndicador,
} from './indicadores.js';

/**
 * Reporte por informe (RF-81): qué pasó con los hallazgos que dejó un informe, dónde están las desviaciones y qué
 * conviene atender. Las conclusiones y las recomendaciones **no son un texto libre ni una opinión**: cada frase la
 * produce una regla explícita sobre las cifras del propio informe y cita la cifra o los códigos que la sustentan. Si
 * la regla no se cumple, la frase no aparece. Es una función pura, con pruebas.
 */

export interface HallazgoDelReporte {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  readonly estado: EstadoHallazgo;
  /** `AAAA-MM-DD`. */
  readonly fechaCompromiso: string | null;
  readonly cerradoEl: string | null;
  readonly avance: number;
  readonly reprogramaciones: number;
  /** Desde cuándo está en su estado actual; `null` si no se conoce. */
  readonly enEstadoDesde: string | null;
}

export interface FilaDeHallazgo extends HallazgoDelReporte {
  readonly alerta: AlertaHallazgo | null;
  readonly diasVencido: number | null;
  readonly diasEnDecision: number | null;
}

export interface ParametrosDelReporte {
  readonly hoy: string;
  readonly diasPorVencer: number;
  /** Meta y sentido del indicador «cumplimiento de fechas», de la configuración; `null` si no está activo. */
  readonly meta: { readonly meta: number; readonly operador: '>=' | '<=' } | null;
}

export interface AnalisisDelReporte {
  readonly indicadores: {
    readonly total: number;
    readonly abiertos: number;
    readonly cerrados: number;
    readonly vencidos: number;
    readonly porVencer: number;
    readonly sinPlan: number;
    readonly avancePromedio: number | null;
    readonly reprogramadosDosOMas: number;
    readonly decisionesEstancadas: number;
    readonly cumplimientoDeFechas: {
      readonly valor: number | null;
      readonly cumplen: number;
      readonly exigibles: number;
      readonly meta: number | null;
      readonly operador: '>=' | '<=' | null;
      readonly semaforo: SemaforoIndicador;
    };
  };
  readonly porRiesgo: { riesgo: RiesgoHallazgo; total: number; abiertos: number }[];
  readonly porArea: { nombre: string; total: number; abiertos: number; vencidos: number }[];
  readonly hallazgos: FilaDeHallazgo[];
  readonly resumen: string[];
  readonly conclusiones: string[];
  readonly recomendaciones: string[];
}

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

const plural = (cantidad: number, singular: string, plural: string): string =>
  `${String(cantidad)} ${cantidad === 1 ? singular : plural}`;

const listarCodigos = (filas: readonly FilaDeHallazgo[], maximo = 6): string => {
  const codigos = filas.slice(0, maximo).map((fila) => fila.codigo);
  const resto = filas.length - codigos.length;
  return resto > 0 ? `${codigos.join(', ')} y ${String(resto)} más` : codigos.join(', ');
};

/** Orden de lectura del reporte: lo vencido primero (el más atrasado arriba), luego lo abierto y al final lo cerrado. */
function ordenarFilas(filas: readonly FilaDeHallazgo[]): FilaDeHallazgo[] {
  const peso = (fila: FilaDeHallazgo): number =>
    fila.diasVencido !== null ? 0 : esCerrado(fila.estado) ? 2 : 1;
  return [...filas].sort(
    (a, b) =>
      peso(a) - peso(b) ||
      (b.diasVencido ?? 0) - (a.diasVencido ?? 0) ||
      a.codigo.localeCompare(b.codigo),
  );
}

export function analizarInforme(
  hallazgos: readonly HallazgoDelReporte[],
  parametros: ParametrosDelReporte,
): AnalisisDelReporte {
  const { hoy, diasPorVencer } = parametros;
  const filas = ordenarFilas(
    hallazgos.map((hallazgo): FilaDeHallazgo => {
      const alerta = alertaDeHallazgo(
        hallazgo.estado,
        hallazgo.fechaCompromiso,
        hoy,
        diasPorVencer,
      );
      return {
        ...hallazgo,
        alerta,
        diasVencido:
          alerta === 'vencido' && hallazgo.fechaCompromiso !== null
            ? diasEntre(hallazgo.fechaCompromiso, hoy)
            : null,
        diasEnDecision:
          (ESTADOS_ESPERANDO_DECISION as readonly string[]).includes(hallazgo.estado) &&
          hallazgo.enEstadoDesde !== null
            ? Math.max(0, diasEntre(hallazgo.enEstadoDesde, hoy))
            : null,
      };
    }),
  );

  const abiertas = filas.filter((fila) => !esCerrado(fila.estado));
  const vencidas = filas.filter((fila) => fila.alerta === 'vencido');
  const porVencer = filas.filter((fila) => fila.alerta === 'por_vencer');
  const sinPlan = filas.filter((fila) => fila.alerta === 'sin_plan');
  const estancadas = filas.filter(
    (fila) => fila.diasEnDecision !== null && fila.diasEnDecision >= diasPorVencer,
  );
  const reprogramadas = filas.filter((fila) => fila.reprogramaciones >= 2);
  const cerradas = filas.length - abiertas.length;
  const avancePromedio =
    abiertas.length === 0
      ? null
      : Math.round(abiertas.reduce((suma, fila) => suma + fila.avance, 0) / abiertas.length);

  const fechas = cumplimientoDeFechas(
    filas.map((fila) => ({
      estado: fila.estado,
      riesgo: fila.riesgo,
      cargoId: '',
      fechaCompromiso: fila.fechaCompromiso,
      cerradoEl: fila.cerradoEl,
      creadoEl: '',
      enEstadoDesde: fila.enEstadoDesde,
    })),
    hoy,
  );
  const semaforo = semaforoDe(
    fechas.porcentaje,
    parametros.meta?.meta ?? null,
    parametros.meta?.operador ?? null,
  );

  const porArea = [...new Set(filas.map((fila) => fila.area))]
    .map((nombre) => {
      const delArea = filas.filter((fila) => fila.area === nombre);
      return {
        nombre,
        total: delArea.length,
        abiertos: delArea.filter((fila) => !esCerrado(fila.estado)).length,
        vencidos: delArea.filter((fila) => fila.alerta === 'vencido').length,
      };
    })
    .sort(
      (a, b) =>
        b.vencidos - a.vencidos || b.abiertos - a.abiertos || a.nombre.localeCompare(b.nombre),
    );

  const porRiesgo = RIESGOS_HALLAZGO.map((riesgo) => {
    const delRiesgo = filas.filter((fila) => fila.riesgo === riesgo);
    return {
      riesgo,
      total: delRiesgo.length,
      abiertos: delRiesgo.filter((fila) => !esCerrado(fila.estado)).length,
    };
  });

  // ───── Resumen: qué pasó, en una frase por hecho ─────
  const resumen: string[] = [];
  if (filas.length === 0) {
    resumen.push('El informe no tiene hallazgos registrados.');
  } else {
    resumen.push(
      `El informe dejó ${plural(filas.length, 'hallazgo', 'hallazgos')}: ${plural(cerradas, 'cerrado', 'cerrados')} (${String(Math.round((cerradas / filas.length) * 100))} %) y ${plural(abiertas.length, 'abierto', 'abiertos')}.`,
    );
    resumen.push(
      vencidas.length === 0
        ? 'Ningún hallazgo abierto ha pasado su fecha compromiso.'
        : `${plural(vencidas.length, 'hallazgo está vencido', 'hallazgos están vencidos')}; el más atrasado (${vencidas[0]?.codigo ?? ''}) lleva ${String(vencidas[0]?.diasVencido ?? 0)} días.`,
    );
    if (fechas.porcentaje !== null) {
      const metaTexto =
        parametros.meta === null
          ? ''
          : ` (meta ${parametros.meta.operador === '>=' ? '≥' : '≤'} ${String(parametros.meta.meta)} %)`;
      resumen.push(
        `Cumplimiento de fechas: ${String(fechas.porcentaje)} %${metaTexto}: ${String(fechas.cumplen)} de ${String(fechas.exigibles)} recomendaciones exigibles se cumplieron a tiempo.`,
      );
    }
  }

  // ───── Conclusiones: cada una depende de una regla y cita su cifra ─────
  const conclusiones: string[] = [];
  const altasAbiertas = abiertas.filter((fila) => fila.riesgo === 'alto');
  if (altasAbiertas.length > 0) {
    conclusiones.push(
      `${plural(altasAbiertas.length, 'hallazgo de riesgo alto sigue abierto', 'hallazgos de riesgo alto siguen abiertos')} (${listarCodigos(altasAbiertas)}).`,
    );
  }
  const mayor = porArea[0];
  if (vencidas.length >= 2 && mayor && mayor.vencidos * 2 >= vencidas.length) {
    conclusiones.push(
      `${mayor.nombre} concentra ${String(mayor.vencidos)} de los ${String(vencidas.length)} hallazgos vencidos.`,
    );
  }
  if (estancadas.length > 0) {
    conclusiones.push(
      `${plural(estancadas.length, 'hallazgo lleva', 'hallazgos llevan')} ${String(diasPorVencer)} días o más esperando una decisión interna (${listarCodigos(estancadas)}); mientras nadie decide, no corre ningún plazo.`,
    );
  }
  if (reprogramadas.length > 0) {
    conclusiones.push(
      `${plural(reprogramadas.length, 'hallazgo fue reprogramado', 'hallazgos fueron reprogramados')} dos o más veces (${listarCodigos(reprogramadas)}): su plazo original ya no se sostiene.`,
    );
  }
  if (sinPlan.length > 0) {
    conclusiones.push(
      `${plural(sinPlan.length, 'hallazgo aún no tiene', 'hallazgos aún no tienen')} un plan de acción aprobado (${listarCodigos(sinPlan)}).`,
    );
  }
  if (semaforo === 'rojo' || semaforo === 'amarillo') {
    conclusiones.push(
      `El cumplimiento de fechas (${String(fechas.porcentaje ?? 0)} %) ${semaforo === 'rojo' ? 'está por debajo de' : 'está cerca de'} la meta de la cooperativa.`,
    );
  }
  if (filas.length > 0 && conclusiones.length === 0) {
    conclusiones.push(
      'No se detectaron desviaciones: ninguna de las reglas del análisis se activó.',
    );
  }

  // ───── Recomendaciones: una por conclusión que pide una acción, con su sustento ─────
  const recomendaciones: string[] = [];
  if (vencidas.length > 0) {
    const areas = porArea.filter((area) => area.vencidos > 0).map((area) => area.nombre);
    recomendaciones.push(
      `Acordar con ${areas.slice(0, 3).join(', ')}${areas.length > 3 ? ' y otras áreas' : ''} la regularización de ${plural(vencidas.length, 'hallazgo vencido', 'hallazgos vencidos')}${vencidas.length === 1 ? '' : `, empezando por ${vencidas.some((fila) => fila.riesgo === 'alto') ? 'los de riesgo alto' : 'los más atrasados'}`}.`,
    );
  }
  if (estancadas.length > 0) {
    recomendaciones.push(
      `Resolver las decisiones pendientes de ${listarCodigos(estancadas)}: la espera más larga es de ${String(Math.max(...estancadas.map((fila) => fila.diasEnDecision ?? 0)))} días.`,
    );
  }
  if (reprogramadas.length > 0) {
    recomendaciones.push(
      `Revisar con las áreas si los plazos de ${listarCodigos(reprogramadas)} son realistas antes de aprobar otra reprogramación.`,
    );
  }
  if (sinPlan.length > 0) {
    recomendaciones.push(
      `Pedir el plan de acción de ${listarCodigos(sinPlan)} a las áreas responsables.`,
    );
  }

  return {
    indicadores: {
      total: filas.length,
      abiertos: abiertas.length,
      cerrados: cerradas,
      vencidos: vencidas.length,
      porVencer: porVencer.length,
      sinPlan: sinPlan.length,
      avancePromedio,
      reprogramadosDosOMas: reprogramadas.length,
      decisionesEstancadas: estancadas.length,
      cumplimientoDeFechas: {
        valor: fechas.porcentaje,
        cumplen: fechas.cumplen,
        exigibles: fechas.exigibles,
        meta: parametros.meta?.meta ?? null,
        operador: parametros.meta?.operador ?? null,
        semaforo,
      },
    },
    porRiesgo,
    porArea,
    hallazgos: filas,
    resumen,
    conclusiones,
    recomendaciones,
  };
}
