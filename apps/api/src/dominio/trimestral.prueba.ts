import { describe, expect, it } from 'vitest';
import {
  esDiaHabil,
  estaInactivo,
  limitesDelPeriodo,
  mesesDelPeriodo,
  periodoAnterior,
  periodoDe,
  periodoQueSeDebeGenerar,
  primerDiaHabilTrasElCierre,
  puedeConocerse,
  puedeEnviarse,
} from './trimestral.js';

describe('periodos trimestrales', () => {
  it('cada día pertenece a su trimestre', () => {
    expect(periodoDe('2026-01-01')).toBe('2026-Q1');
    expect(periodoDe('2026-03-31')).toBe('2026-Q1');
    expect(periodoDe('2026-04-01')).toBe('2026-Q2');
    expect(periodoDe('2026-12-31')).toBe('2026-Q4');
  });

  it('da los límites, los meses y el trimestre anterior (también al cruzar el año)', () => {
    expect(limitesDelPeriodo('2026-Q3')).toEqual({ desde: '2026-07-01', hasta: '2026-09-30' });
    expect(limitesDelPeriodo('2028-Q1')).toEqual({ desde: '2028-01-01', hasta: '2028-03-31' });
    expect(mesesDelPeriodo('2026-Q4')).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(periodoAnterior('2026-Q3')).toBe('2026-Q2');
    expect(periodoAnterior('2027-Q1')).toBe('2026-Q4');
  });

  it('rechaza un periodo mal escrito', () => {
    expect(() => limitesDelPeriodo('2026-T3')).toThrow();
  });
});

describe('cuándo se genera el informe', () => {
  it('el primer día hábil después del cierre: salta el fin de semana', () => {
    // 30/09/2026 es miércoles: el informe del 3.er trimestre sale el jueves 1/10.
    expect(primerDiaHabilTrasElCierre('2026-Q3')).toBe('2026-10-01');
    // 31/12/2026 es jueves: el 1/1/2027 es viernes (día hábil para el sistema).
    expect(primerDiaHabilTrasElCierre('2026-Q4')).toBe('2027-01-01');
    // 30/06/2029 es sábado: el primer día hábil es el lunes 2/7.
    expect(primerDiaHabilTrasElCierre('2029-Q2')).toBe('2029-07-02');
    expect(esDiaHabil('2029-07-01')).toBe(false);
  });

  it('el trimestre que cierra se ofrece desde su primer día hábil y el resto del trimestre siguiente', () => {
    // El último día del 3.er trimestre todavía corresponde el informe del 2.º (ya debería existir).
    expect(periodoQueSeDebeGenerar('2026-09-30')).toBe('2026-Q2');
    expect(periodoQueSeDebeGenerar('2026-10-01')).toBe('2026-Q3');
    expect(periodoQueSeDebeGenerar('2026-11-23')).toBe('2026-Q3');
    expect(periodoQueSeDebeGenerar('2029-07-01')).toBeNull();
    expect(periodoQueSeDebeGenerar('2029-07-02')).toBe('2029-Q2');
  });
});

describe('estados y revisión de accesos', () => {
  it('se envía el borrador y el órgano conoce solo lo enviado', () => {
    expect(puedeEnviarse('borrador')).toBe(true);
    expect(puedeEnviarse('enviado')).toBe(false);
    expect(puedeConocerse('enviado')).toBe(true);
    expect(puedeConocerse('borrador')).toBe(false);
    expect(puedeConocerse('conocido')).toBe(false);
  });

  it('una cuenta que nunca ingresó o lleva más de 90 días sin hacerlo se destaca', () => {
    expect(estaInactivo(null, '2026-11-23')).toBe(true);
    expect(estaInactivo('2026-08-01', '2026-11-23')).toBe(true);
    expect(estaInactivo('2026-09-01', '2026-11-23')).toBe(false);
  });
});
