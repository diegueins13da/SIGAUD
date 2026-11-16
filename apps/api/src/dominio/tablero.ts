import {
  ESTADOS_HALLAZGO_CERRADO,
  TRAMOS_ANTIGUEDAD,
  alertaDeHallazgo,
  diasEntre,
  type EstadoHallazgo,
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
  /** Desde cuándo está en su estado actual (el último movimiento de su historial); `null` si no se conoce. */
  readonly enEstadoDesde: string | null;
}

export interface ParametrosTablero {
  readonly hoy: string;
  readonly diasPorVencer: number;
}

export interface ConteosDelTablero {
  readonly abiertos: number;
  readonly vencidos: number;
  readonly porVencer: number;
  readonly sinPlan: number;
  readonly completados: number;
  readonly riesgosAsumidos: number;
}

export interface ParteDelTablero {
  readonly conteos: ConteosDelTablero;
  readonly porCargo: { cargoId: string; abiertos: number; vencidos: number }[];
  readonly antiguedad: { tramo: TramoAntiguedad; cantidad: number }[];
}

const esCerrado = (estado: EstadoHallazgo): boolean =>
  (ESTADOS_HALLAZGO_CERRADO as readonly string[]).includes(estado);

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
 * Conteos del dashboard (RF-80) a partir de los hallazgos de los informes emitidos: abiertos, vencidos, por
 * vencer, sin plan, y su reparto por área y por antigüedad del atraso. Es una función pura. Las alertas salen de la
 * misma regla que la lista de hallazgos (RF-50), para que ambas pantallas nunca discrepen.
 */
export function calcularTablero(
  hallazgos: readonly HallazgoParaTablero[],
  parametros: ParametrosTablero,
): ParteDelTablero {
  const { hoy, diasPorVencer } = parametros;
  const porCargo = new Map<string, { abiertos: number; vencidos: number }>();
  const antiguedad = new Map<TramoAntiguedad, number>();
  let vencidos = 0;
  let porVencer = 0;
  let sinPlan = 0;
  let completados = 0;
  let riesgosAsumidos = 0;
  let abiertos = 0;

  for (const hallazgo of hallazgos) {
    if (hallazgo.estado === 'completado') completados += 1;
    if (hallazgo.estado === 'riesgo_asumido') riesgosAsumidos += 1;
    if (esCerrado(hallazgo.estado)) continue;

    abiertos += 1;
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

  return {
    conteos: { abiertos, vencidos, porVencer, sinPlan, completados, riesgosAsumidos },
    porCargo: [...porCargo.entries()]
      .map(([cargoId, cifras]) => ({ cargoId, ...cifras }))
      .toSorted(
        (a, b) =>
          b.vencidos - a.vencidos || b.abiertos - a.abiertos || a.cargoId.localeCompare(b.cargoId),
      ),
    antiguedad: TRAMOS_ANTIGUEDAD.map((tramo) => ({ tramo, cantidad: antiguedad.get(tramo) ?? 0 })),
  };
}
