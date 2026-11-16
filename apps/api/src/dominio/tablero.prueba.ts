import { describe, expect, it } from 'vitest';
import {
  calcularTablero,
  mesesHasta,
  tramoDeAntiguedad,
  type HallazgoParaTablero,
} from './tablero.js';

const PARAMETROS = { hoy: '2027-03-10', diasPorVencer: 15, mesesDeTendencia: 4 } as const;

const hallazgo = (extra: Partial<HallazgoParaTablero>): HallazgoParaTablero => ({
  estado: 'en_curso',
  riesgo: 'medio',
  cargoId: 'cargo-a',
  fechaCompromiso: '2027-06-01',
  cerradoEl: null,
  creadoEl: '2027-03-01',
  ...extra,
});

describe('tramoDeAntiguedad', () => {
  it('reparte los días de atraso en tramos de 30 días', () => {
    expect([1, 30, 31, 60, 61, 90, 91, 400].map((dias) => tramoDeAntiguedad(dias))).toEqual([
      '1_30',
      '1_30',
      '31_60',
      '31_60',
      '61_90',
      '61_90',
      'mas_90',
      'mas_90',
    ]);
  });
});

describe('mesesHasta', () => {
  it('termina en el mes de hoy y cruza el cambio de año', () => {
    expect(mesesHasta('2027-02-10', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});

describe('calcularTablero', () => {
  it('sin hallazgos todo queda en cero y el porcentaje, sin dato', () => {
    const tablero = calcularTablero([], PARAMETROS);
    expect(tablero.indicadores).toEqual({
      abiertos: 0,
      vencidos: 0,
      porVencer: 0,
      sinPlan: 0,
      completados: 0,
      riesgosAsumidos: 0,
    });
    expect(tablero.porEstado).toEqual([]);
    expect(tablero.recomendacionesEnPlazo).toEqual({ cumplen: 0, total: 0, porcentaje: null });
    expect(tablero.tendencia).toHaveLength(4);
  });

  it('cuenta abiertos por estado y por riesgo, y deja fuera lo cerrado', () => {
    const tablero = calcularTablero(
      [
        hallazgo({ estado: 'esperando_respuesta', fechaCompromiso: null, riesgo: 'alto' }),
        hallazgo({ estado: 'en_curso', riesgo: 'alto' }),
        hallazgo({ estado: 'en_curso', riesgo: 'bajo' }),
        hallazgo({ estado: 'completado', cerradoEl: '2027-02-01' }),
        hallazgo({ estado: 'riesgo_asumido', fechaCompromiso: null }),
      ],
      PARAMETROS,
    );
    expect(tablero.indicadores).toMatchObject({
      abiertos: 3,
      sinPlan: 1,
      completados: 1,
      riesgosAsumidos: 1,
    });
    expect(tablero.porEstado).toEqual([
      { estado: 'esperando_respuesta', cantidad: 1 },
      { estado: 'en_curso', cantidad: 2 },
    ]);
    expect(tablero.porRiesgo).toEqual([
      { riesgo: 'alto', cantidad: 2 },
      { riesgo: 'bajo', cantidad: 1 },
    ]);
  });

  it('separa vencidos y por vencer con la regla de la alerta, y mide la antigüedad del atraso', () => {
    const tablero = calcularTablero(
      [
        hallazgo({ fechaCompromiso: '2027-03-09' }),
        hallazgo({ fechaCompromiso: '2027-01-01' }),
        hallazgo({ fechaCompromiso: '2026-10-01' }),
        hallazgo({ fechaCompromiso: '2027-03-25' }),
        hallazgo({ fechaCompromiso: '2027-03-26' }),
      ],
      PARAMETROS,
    );
    expect(tablero.indicadores).toMatchObject({ abiertos: 5, vencidos: 3, porVencer: 1 });
    expect(tablero.antiguedad).toEqual([
      { tramo: '1_30', cantidad: 1 },
      { tramo: '31_60', cantidad: 0 },
      { tramo: '61_90', cantidad: 1 },
      { tramo: 'mas_90', cantidad: 1 },
    ]);
  });

  it('ordena las áreas por vencidos y luego por abiertos', () => {
    const tablero = calcularTablero(
      [
        hallazgo({ cargoId: 'a' }),
        hallazgo({ cargoId: 'a' }),
        hallazgo({ cargoId: 'a' }),
        hallazgo({ cargoId: 'b', fechaCompromiso: '2027-01-01' }),
        hallazgo({ cargoId: 'c', fechaCompromiso: '2027-01-01' }),
        hallazgo({ cargoId: 'c', fechaCompromiso: '2027-01-02' }),
      ],
      PARAMETROS,
    );
    expect(tablero.porCargo).toEqual([
      { cargoId: 'c', abiertos: 2, vencidos: 2 },
      { cargoId: 'b', abiertos: 1, vencidos: 1 },
      { cargoId: 'a', abiertos: 3, vencidos: 0 },
    ]);
  });

  it('las recomendaciones en plazo cuentan los hallazgos con plan: los no vencidos y los completados a tiempo', () => {
    const tablero = calcularTablero(
      [
        hallazgo({ fechaCompromiso: '2027-06-01' }),
        hallazgo({ fechaCompromiso: '2027-01-01' }),
        hallazgo({ estado: 'completado', fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-01' }),
        hallazgo({ estado: 'completado', fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-20' }),
        // Sin plan o con el riesgo asumido no hay un plazo que cumplir.
        hallazgo({ estado: 'esperando_respuesta', fechaCompromiso: null }),
        hallazgo({ estado: 'riesgo_asumido', fechaCompromiso: null }),
      ],
      PARAMETROS,
    );
    expect(tablero.recomendacionesEnPlazo).toEqual({ cumplen: 2, total: 4, porcentaje: 50 });
  });

  it('la tendencia cuenta los nuevos por mes de alta y los cerrados por mes de cierre', () => {
    const tablero = calcularTablero(
      [
        hallazgo({ creadoEl: '2027-01-15' }),
        hallazgo({ creadoEl: '2027-03-02' }),
        hallazgo({ creadoEl: '2027-03-09' }),
        hallazgo({ estado: 'completado', creadoEl: '2026-12-01', cerradoEl: '2027-03-05' }),
        hallazgo({ estado: 'desestimado', creadoEl: '2026-11-01', cerradoEl: '2027-01-20' }),
      ],
      PARAMETROS,
    );
    expect(tablero.tendencia).toEqual([
      { mes: '2026-12', nuevos: 1, cerrados: 0 },
      { mes: '2027-01', nuevos: 1, cerrados: 1 },
      { mes: '2027-02', nuevos: 0, cerrados: 0 },
      { mes: '2027-03', nuevos: 2, cerrados: 1 },
    ]);
  });
});
