import {
  ESTADOS_HALLAZGO_CERRADO,
  alertaDeHallazgo,
  diasEntre,
  type AlertaHallazgo,
  type EstadoHallazgo,
  type RiesgoHallazgo,
} from '@sigaud/shared';

/**
 * Lo que el dashboard pide a quien lo mira que haga: los hallazgos críticos, lo que está por vencer, qué informes
 * tienen más pendiente y si el plan cubre lo más riesgoso. Funciones puras: ninguna cifra se estima.
 */

export interface HallazgoParaAccion {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  readonly estado: EstadoHallazgo;
  /** `AAAA-MM-DD`. */
  readonly fechaCompromiso: string | null;
  readonly informe: { readonly id: string; readonly codigo: string; readonly asunto: string };
}

export interface HallazgoCritico {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  readonly alerta: AlertaHallazgo;
  /** Días de atraso (si está vencido) o 0. */
  readonly diasVencido: number;
  /** Por qué está en la lista, dicho con la regla que lo puso ahí. */
  readonly motivo: 'vencido' | 'riesgo_alto_por_vencer' | 'riesgo_alto_sin_plan';
}

const PESO_DEL_RIESGO: Record<RiesgoHallazgo, number> = { alto: 0, medio: 1, bajo: 2 };

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

/**
 * Hallazgos críticos, en el orden en que conviene atenderlos: los vencidos (el de riesgo más alto y el más atrasado
 * primero) y, aunque todavía no vencieron, los de riesgo alto que están por vencer o siguen sin plan.
 */
export function hallazgosCriticos(
  hallazgos: readonly HallazgoParaAccion[],
  hoy: string,
  diasPorVencer: number,
  maximo: number,
): { filas: HallazgoCritico[]; total: number } {
  const candidatos: HallazgoCritico[] = hallazgos.flatMap((fila): HallazgoCritico[] => {
    if (esCerrado(fila.estado)) return [];
    const alerta = alertaDeHallazgo(fila.estado, fila.fechaCompromiso, hoy, diasPorVencer);
    const diasVencido =
      alerta === 'vencido' && fila.fechaCompromiso ? diasEntre(fila.fechaCompromiso, hoy) : 0;
    const base = {
      id: fila.id,
      codigo: fila.codigo,
      titulo: fila.titulo,
      riesgo: fila.riesgo,
      area: fila.area,
      diasVencido,
    };
    if (alerta === 'vencido') return [{ ...base, alerta, motivo: 'vencido' }];
    if (fila.riesgo === 'alto' && alerta === 'por_vencer') {
      return [{ ...base, alerta, motivo: 'riesgo_alto_por_vencer' }];
    }
    if (fila.riesgo === 'alto' && alerta === 'sin_plan') {
      return [{ ...base, alerta, motivo: 'riesgo_alto_sin_plan' }];
    }
    return [];
  });
  const orden = (fila: HallazgoCritico): number => (fila.motivo === 'vencido' ? 0 : 1);
  candidatos.sort(
    (a, b) =>
      orden(a) - orden(b) ||
      PESO_DEL_RIESGO[a.riesgo] - PESO_DEL_RIESGO[b.riesgo] ||
      b.diasVencido - a.diasVencido ||
      a.codigo.localeCompare(b.codigo),
  );
  return { filas: candidatos.slice(0, maximo), total: candidatos.length };
}

export interface VencimientoProximo {
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly riesgo: RiesgoHallazgo;
  readonly area: string;
  readonly fechaCompromiso: string;
  /** Días que faltan; 0 es hoy. */
  readonly diasRestantes: number;
}

/** Lo que vence en los próximos `ventana` días (con plan aprobado y aún abierto), lo más cercano primero. */
export function vencimientosProximos(
  hallazgos: readonly HallazgoParaAccion[],
  hoy: string,
  ventana: number,
  maximo: number,
): { filas: VencimientoProximo[]; total: number } {
  const filas = hallazgos
    .flatMap((fila): VencimientoProximo[] => {
      if (esCerrado(fila.estado) || fila.fechaCompromiso === null) return [];
      if (alertaDeHallazgo(fila.estado, fila.fechaCompromiso, hoy, ventana) !== 'por_vencer') {
        return [];
      }
      return [
        {
          id: fila.id,
          codigo: fila.codigo,
          titulo: fila.titulo,
          riesgo: fila.riesgo,
          area: fila.area,
          fechaCompromiso: fila.fechaCompromiso,
          diasRestantes: diasEntre(hoy, fila.fechaCompromiso),
        },
      ];
    })
    .sort(
      (a, b) =>
        a.diasRestantes - b.diasRestantes ||
        PESO_DEL_RIESGO[a.riesgo] - PESO_DEL_RIESGO[b.riesgo] ||
        a.codigo.localeCompare(b.codigo),
    );
  return { filas: filas.slice(0, maximo), total: filas.length };
}

export interface AvanceDeInforme {
  readonly id: string;
  readonly codigo: string;
  readonly asunto: string;
  readonly total: number;
  readonly cerrados: number;
  readonly vencidos: number;
  readonly enCurso: number;
}

/** Cómo va cada informe: cuántos de sus hallazgos están cerrados, vencidos o en curso; los más rezagados primero. */
export function avancePorInforme(
  hallazgos: readonly HallazgoParaAccion[],
  hoy: string,
  diasPorVencer: number,
  maximo: number,
): AvanceDeInforme[] {
  const grupos = new Map<
    string,
    { informe: HallazgoParaAccion['informe']; filas: HallazgoParaAccion[] }
  >();
  for (const fila of hallazgos) {
    const grupo = grupos.get(fila.informe.id) ?? { informe: fila.informe, filas: [] };
    grupo.filas.push(fila);
    grupos.set(fila.informe.id, grupo);
  }
  return [...grupos.values()]
    .map(({ informe, filas }): AvanceDeInforme => {
      const cerrados = filas.filter((fila) => esCerrado(fila.estado)).length;
      const vencidos = filas.filter(
        (fila) =>
          alertaDeHallazgo(fila.estado, fila.fechaCompromiso, hoy, diasPorVencer) === 'vencido',
      ).length;
      return {
        id: informe.id,
        codigo: informe.codigo,
        asunto: informe.asunto,
        total: filas.length,
        cerrados,
        vencidos,
        enCurso: filas.length - cerrados - vencidos,
      };
    })
    .filter((fila) => fila.total - fila.cerrados > 0)
    .sort(
      (a, b) =>
        b.vencidos - a.vencidos ||
        b.total - b.cerrados - (a.total - a.cerrados) ||
        a.codigo.localeCompare(b.codigo),
    )
    .slice(0, maximo);
}

export interface NivelDeCobertura {
  readonly nombre: string;
  readonly unidades: number;
  readonly ejecutadas: number;
  /** Con un trabajo programado que todavía no se ejecuta. */
  readonly programadas: number;
  readonly sinTrabajo: number;
}

/**
 * Cobertura del plan por nivel de riesgo (P2): de las unidades de cada nivel, cuántas ya se auditaron, cuántas tienen
 * un trabajo programado y cuántas no tienen ninguno. Una unidad cuenta como «ejecutada» si algún trabajo suyo lo está.
 */
export function coberturaPorNivel(
  unidades: readonly { codigo: string; nivel: string }[],
  actividades: readonly { codigoUnidad: string | null; estado: string }[],
  ordenDeNiveles: readonly string[],
): NivelDeCobertura[] {
  return ordenDeNiveles
    .map((nombre): NivelDeCobertura => {
      const delNivel = unidades.filter((unidad) => unidad.nivel === nombre);
      let ejecutadas = 0;
      let programadas = 0;
      for (const unidad of delNivel) {
        const suyas = actividades.filter((actividad) => actividad.codigoUnidad === unidad.codigo);
        if (suyas.some((actividad) => actividad.estado === 'ejecutada')) ejecutadas += 1;
        else if (suyas.length > 0) programadas += 1;
      }
      return {
        nombre,
        unidades: delNivel.length,
        ejecutadas,
        programadas,
        sinTrabajo: delNivel.length - ejecutadas - programadas,
      };
    })
    .filter((nivel) => nivel.unidades > 0);
}
