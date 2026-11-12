import { describe, expect, it } from 'vitest';
import {
  puedeDecidirseRiesgo,
  puedeRechazarseRiesgo,
  puedeTomarseConocimiento,
} from './riesgo-asumido.js';

const pendiente = {
  estadoHallazgo: 'riesgo_por_aprobar_gerencia',
  estadoRiesgo: 'pendiente_gerencia',
} as const;
const aprobado = { estadoHallazgo: 'riesgo_asumido', estadoRiesgo: 'aprobado' } as const;

describe('puedeDecidirseRiesgo', () => {
  it('la Gerencia decide una propuesta pendiente', () => {
    expect(puedeDecidirseRiesgo(pendiente)).toEqual({ permitido: true });
  });

  it('no decide dos veces ni cuando el hallazgo está en otro estado', () => {
    expect(puedeDecidirseRiesgo(aprobado)).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoHallazgo: 'riesgo_asumido' },
    });
    expect(
      puedeDecidirseRiesgo({ estadoHallazgo: 'en_curso', estadoRiesgo: 'pendiente_gerencia' })
        .permitido,
    ).toBe(false);
    expect(
      puedeDecidirseRiesgo({
        estadoHallazgo: 'riesgo_por_aprobar_gerencia',
        estadoRiesgo: 'rechazado',
      }).permitido,
    ).toBe(false);
  });
});

describe('puedeRechazarseRiesgo', () => {
  it('exige el motivo', () => {
    expect(puedeRechazarseRiesgo({ ...pendiente, motivo: 'Es un riesgo alto' })).toEqual({
      permitido: true,
    });
    for (const motivo of [undefined, '', '   ']) {
      expect(puedeRechazarseRiesgo({ ...pendiente, motivo })).toEqual({
        permitido: false,
        rechazo: { codigo: 'MOTIVO_REQUERIDO' },
      });
    }
  });

  it('no rechaza lo que ya no está pendiente', () => {
    expect(puedeRechazarseRiesgo({ ...aprobado, motivo: 'x' }).permitido).toBe(false);
  });
});

describe('puedeTomarseConocimiento', () => {
  it('el órgano toma conocimiento de un riesgo aprobado, con el acta', () => {
    expect(puedeTomarseConocimiento({ ...aprobado, acta: 'CV-014-2027' })).toEqual({
      permitido: true,
    });
  });

  it('sin acta no se registra', () => {
    for (const acta of [undefined, '', '  ']) {
      expect(puedeTomarseConocimiento({ ...aprobado, acta })).toEqual({
        permitido: false,
        rechazo: { codigo: 'ACTA_REQUERIDA' },
      });
    }
  });

  it('no antes de que la Gerencia apruebe ni una segunda vez', () => {
    expect(puedeTomarseConocimiento({ ...pendiente, acta: 'A' }).permitido).toBe(false);
    expect(
      puedeTomarseConocimiento({
        estadoHallazgo: 'riesgo_asumido',
        estadoRiesgo: 'conocido',
        acta: 'A',
      }).permitido,
    ).toBe(false);
  });
});
