import {
  ESTADOS_HALLAZGO,
  ESTADOS_HALLAZGO_CERRADO,
  ESTADOS_HALLAZGO_CON_PLAZO,
  RIESGOS_HALLAZGO,
  TRAMOS_ANTIGUEDAD,
  alertaDeHallazgo,
  diasEntre,
  type EstadoHallazgo,
  type RespuestaTablero,
  type RiesgoHallazgo,
  type TramoAntiguedad,
} from '@sigaud/shared';

/** Lo que el tablero necesita de cada hallazgo: nada de textos ni de personas. */
export interface HallazgoParaTablero {
  readonly estado: EstadoHallazgo;
  readonly riesgo: RiesgoHallazgo;
  readonly cargoId: string;
  /** `AAAA-MM-DD`. */
  readonly fechaCompromiso: string | null;
  readonly cerradoEl: string | null;
  readonly creadoEl: string;
}

export interface ParametrosTablero {
  readonly hoy: string;
  readonly diasPorVencer: number;
  /** Cuántos meses, contando el actual, tiene la tendencia. */
  readonly mesesDeTendencia: number;
}

type ParteDelTablero = Pick<
  RespuestaTablero,
  'indicadores' | 'porEstado' | 'porRiesgo' | 'antiguedad' | 'recomendacionesEnPlazo' | 'tendencia'
> & { readonly porCargo: { cargoId: string; abiertos: number; vencidos: number }[] };

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

const tieneProgramaCorriendo = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CON_PLAZO as readonly string[]).includes(estado);

/** Tramo de antigüedad de un hallazgo vencido hace `dias` días (1 o más). */
export function tramoDeAntiguedad(dias: number): TramoAntiguedad {
  if (dias <= 30) return '1_30';
  if (dias <= 60) return '31_60';
  if (dias <= 90) return '61_90';
  return 'mas_90';
}

/** Los `cantidad` meses que terminan en el de `hoy`, del más antiguo al actual, como `AAAA-MM`. */
export function mesesHasta(hoy: string, cantidad: number): string[] {
  const [anio = 0, mes = 1] = hoy.split('-').map(Number);
  const meses: string[] = [];
  for (let atras = cantidad - 1; atras >= 0; atras--) {
    const fecha = new Date(Date.UTC(anio, mes - 1 - atras, 1));
    meses.push(
      `${String(fecha.getUTCFullYear())}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`,
    );
  }
  return meses;
}

/**
 * Cifras del dashboard gerencial (RF-80) a partir de los hallazgos de los informes emitidos. Es una función
 * pura: cada pregunta del tablero se responde aquí y se prueba sin base de datos. Las alertas salen de la
 * misma regla que la lista de hallazgos (RF-50), para que ambas pantallas nunca discrepen.
 */
export function calcularTablero(
  hallazgos: readonly HallazgoParaTablero[],
  parametros: ParametrosTablero,
): ParteDelTablero {
  const { hoy, diasPorVencer } = parametros;
  const porEstado = new Map<EstadoHallazgo, number>();
  const porRiesgo = new Map<RiesgoHallazgo, number>();
  const porCargo = new Map<string, { abiertos: number; vencidos: number }>();
  const antiguedad = new Map<TramoAntiguedad, number>();
  let vencidos = 0;
  let porVencer = 0;
  let sinPlan = 0;
  let completados = 0;
  let riesgosAsumidos = 0;
  let abiertos = 0;
  let cumplen = 0;
  let conPlan = 0;

  for (const hallazgo of hallazgos) {
    if (hallazgo.estado === 'completado') completados += 1;
    if (hallazgo.estado === 'riesgo_asumido') riesgosAsumidos += 1;

    // Recomendaciones con plan aprobado: las que corren con plazo y las ya completadas.
    if (hallazgo.estado === 'completado') {
      conPlan += 1;
      if (
        hallazgo.fechaCompromiso === null ||
        hallazgo.cerradoEl === null ||
        hallazgo.cerradoEl <= hallazgo.fechaCompromiso
      ) {
        cumplen += 1;
      }
    } else if (tieneProgramaCorriendo(hallazgo.estado)) {
      conPlan += 1;
      if (
        alertaDeHallazgo(hallazgo.estado, hallazgo.fechaCompromiso, hoy, diasPorVencer) !==
        'vencido'
      ) {
        cumplen += 1;
      }
    }

    if (esCerrado(hallazgo.estado)) continue;
    abiertos += 1;
    porEstado.set(hallazgo.estado, (porEstado.get(hallazgo.estado) ?? 0) + 1);
    porRiesgo.set(hallazgo.riesgo, (porRiesgo.get(hallazgo.riesgo) ?? 0) + 1);
    const alerta = alertaDeHallazgo(hallazgo.estado, hallazgo.fechaCompromiso, hoy, diasPorVencer);
    const cargo = porCargo.get(hallazgo.cargoId) ?? { abiertos: 0, vencidos: 0 };
    cargo.abiertos += 1;
    if (alerta === 'vencido' && hallazgo.fechaCompromiso !== null) {
      vencidos += 1;
      cargo.vencidos += 1;
      const tramo = tramoDeAntiguedad(diasEntre(hallazgo.fechaCompromiso, hoy));
      antiguedad.set(tramo, (antiguedad.get(tramo) ?? 0) + 1);
    } else if (alerta === 'por_vencer') {
      porVencer += 1;
    } else if (alerta === 'sin_plan') {
      sinPlan += 1;
    }
    porCargo.set(hallazgo.cargoId, cargo);
  }

  const meses = mesesHasta(hoy, parametros.mesesDeTendencia);
  const nuevos = new Map<string, number>();
  const cerrados = new Map<string, number>();
  for (const hallazgo of hallazgos) {
    const mesDeAlta = hallazgo.creadoEl.slice(0, 7);
    nuevos.set(mesDeAlta, (nuevos.get(mesDeAlta) ?? 0) + 1);
    if (esCerrado(hallazgo.estado) && hallazgo.cerradoEl !== null) {
      const mesDeCierre = hallazgo.cerradoEl.slice(0, 7);
      cerrados.set(mesDeCierre, (cerrados.get(mesDeCierre) ?? 0) + 1);
    }
  }

  return {
    indicadores: { abiertos, vencidos, porVencer, sinPlan, completados, riesgosAsumidos },
    porEstado: ESTADOS_HALLAZGO.flatMap((estado) => {
      const cantidad = porEstado.get(estado);
      return cantidad ? [{ estado, cantidad }] : [];
    }),
    porRiesgo: RIESGOS_HALLAZGO.flatMap((riesgo) => {
      const cantidad = porRiesgo.get(riesgo);
      return cantidad ? [{ riesgo, cantidad }] : [];
    }),
    porCargo: [...porCargo.entries()]
      .map(([cargoId, cifras]) => ({ cargoId, ...cifras }))
      .toSorted(
        (a, b) =>
          b.vencidos - a.vencidos || b.abiertos - a.abiertos || a.cargoId.localeCompare(b.cargoId),
      ),
    antiguedad: TRAMOS_ANTIGUEDAD.map((tramo) => ({ tramo, cantidad: antiguedad.get(tramo) ?? 0 })),
    recomendacionesEnPlazo: {
      cumplen,
      total: conPlan,
      porcentaje: conPlan === 0 ? null : Math.round((cumplen / conPlan) * 100),
    },
    tendencia: meses.map((mes) => ({
      mes,
      nuevos: nuevos.get(mes) ?? 0,
      cerrados: cerrados.get(mes) ?? 0,
    })),
  };
}
