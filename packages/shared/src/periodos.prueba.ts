import { describe, expect, it } from 'vitest';
import { analizarPeriodo, describirMeses, nombreCortoDelMes, normalizarMeses } from './periodos.js';

describe('analizarPeriodo (los textos del Excel de ejemplo)', () => {
  it.each([
    ['Mar–may', [3, 4, 5]],
    ['Abr–jun', [4, 5, 6]],
    ['Jun–jul', [6, 7]],
    ['Sep–oct', [9, 10]],
    ['Oct', [10]],
    ['Nov', [11]],
    ['Oct–nov', [10, 11]],
    ['Ene–feb y jul', [1, 2, 7]],
    ['Todo el año, informes trimestrales', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
    ['Semestral', [6, 12]],
  ])('«%s» → %j', (texto, meses) => {
    expect(analizarPeriodo(texto)).toEqual({ meses, reconocido: true });
  });

  it('«Según calendario SEPS» no se reconoce: no marca ningún mes (CA-01.1)', () => {
    expect(analizarPeriodo('Según calendario SEPS')).toEqual({ meses: [], reconocido: false });
  });

  it('«SEPS» no se confunde con septiembre', () => {
    expect(analizarPeriodo('Enviar a la SEPS')).toEqual({ meses: [], reconocido: false });
  });

  it('entiende nombres completos, tildes, mayúsculas y «a» entre meses', () => {
    expect(analizarPeriodo('MARZO A MAYO')).toEqual({ meses: [3, 4, 5], reconocido: true });
    expect(analizarPeriodo('Septiembre y Diciembre')).toEqual({ meses: [9, 12], reconocido: true });
    expect(analizarPeriodo('set–oct')).toEqual({ meses: [9, 10], reconocido: true });
  });

  it('una racha puede dar la vuelta al año', () => {
    expect(analizarPeriodo('Nov–feb')).toEqual({ meses: [1, 2, 11, 12], reconocido: true });
  });

  it('otras periodicidades y las no reconocidas', () => {
    expect(analizarPeriodo('Trimestral').meses).toEqual([3, 6, 9, 12]);
    expect(analizarPeriodo('bimestral').meses).toEqual([2, 4, 6, 8, 10, 12]);
    expect(analizarPeriodo('Cuatrimestral').meses).toEqual([4, 8, 12]);
    expect(analizarPeriodo('Mensual').meses).toHaveLength(12);
    expect(analizarPeriodo('Anual')).toEqual({ meses: [], reconocido: false });
    expect(analizarPeriodo('')).toEqual({ meses: [], reconocido: false });
  });
});

describe('describirMeses (inverso de analizarPeriodo)', () => {
  it('escribe los meses como en el Excel', () => {
    expect(describirMeses([3, 4, 5])).toBe('Mar–may');
    expect(describirMeses([1, 2, 7])).toBe('Ene–feb y jul');
    expect(describirMeses([6, 12])).toBe('Jun y dic');
    expect(describirMeses([10])).toBe('Oct');
    expect(describirMeses([6, 7])).toBe('Jun–jul');
    expect(describirMeses([1, 3, 5, 9])).toBe('Ene, mar, may y sep');
    expect(describirMeses([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe('Todo el año');
    expect(describirMeses([])).toBe('Sin meses');
  });

  it('ordena y descarta repetidos y valores fuera de 1 a 12', () => {
    expect(describirMeses([5, 3, 4, 4, 13, 0])).toBe('Mar–may');
  });

  it('lo que se describe se vuelve a entender igual', () => {
    for (const meses of [[3, 4, 5], [1, 2, 7], [6, 12], [10], [1, 3, 5, 9], [6, 7]]) {
      expect(analizarPeriodo(describirMeses(meses)).meses).toEqual(meses);
    }
  });
});

describe('utilidades', () => {
  it('nombreCortoDelMes y normalizarMeses', () => {
    expect(nombreCortoDelMes(1)).toBe('ene');
    expect(nombreCortoDelMes(12)).toBe('dic');
    expect(nombreCortoDelMes(13)).toBe('');
    expect(normalizarMeses([12, 1, 1, 6])).toEqual([1, 6, 12]);
  });
});
