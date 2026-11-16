import { describe, expect, it } from 'vitest';
import {
  calcularTablero,
  mesesHasta,
  tramoDeAntiguedad,
  type HallazgoParaTablero,
} from './tablero.js';

const PARAMETROS = { hoy: '2027-03-10', diasPorVencer: 15 } as const;

const hallazgo = (extra: Partial<HallazgoParaTablero>): HallazgoParaTablero => ({
  estado: 'en_curso',
  riesgo: 'medio',
  cargoId: 'cargo-a',
  fechaCompromiso: '2027-06-01',
  cerradoEl: null,
  creadoEl: '2027-03-01',
  enEstadoDesde: null,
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
  it('sin hallazgos todo queda en cero', () => {
    const tablero = calcularTablero([], PARAMETROS);
    expect(tablero.conteos).toEqual({
      abiertos: 0,
      vencidos: 0,
      porVencer: 0,
      sinPlan: 0,
      completados: 0,
      riesgosAsumidos: 0,
    });
    expect(tablero.porCargo).toEqual([]);
  });

  it('cuenta los abiertos y deja fuera lo cerrado', () => {
    const tablero = calcularTablero(
      [
        hallazgo({ estado: 'esperando_respuesta', fechaCompromiso: null }),
        hallazgo({ estado: 'en_curso' }),
        hallazgo({ estado: 'completado', cerradoEl: '2027-02-01' }),
        hallazgo({ estado: 'riesgo_asumido', fechaCompromiso: null }),
      ],
      PARAMETROS,
    );
    expect(tablero.conteos).toMatchObject({
      abiertos: 2,
      sinPlan: 1,
      completados: 1,
      riesgosAsumidos: 1,
    });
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
    expect(tablero.conteos).toMatchObject({ abiertos: 5, vencidos: 3, porVencer: 1 });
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
});
