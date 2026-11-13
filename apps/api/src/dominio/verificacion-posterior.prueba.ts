import { describe, expect, it } from 'vitest';
import {
  codigoDeReincidencia,
  estaVencidaLaVerificacion,
  puedeRegistrarseVerificacion,
} from './verificacion-posterior.js';

const base = {
  estadoHallazgo: 'completado',
  verificacionPendiente: true,
  actorEsDueno: true,
  resultado: 'confirmada',
  nota: undefined,
} as const;

describe('puedeRegistrarseVerificacion', () => {
  it('el dueño confirma sin necesidad de nota', () => {
    expect(puedeRegistrarseVerificacion(base)).toEqual({ permitido: true });
  });

  it('una reincidencia exige lo encontrado', () => {
    for (const nota of [undefined, '', '   ']) {
      expect(puedeRegistrarseVerificacion({ ...base, resultado: 'reincidente', nota })).toEqual({
        permitido: false,
        rechazo: { codigo: 'MOTIVO_REQUERIDO' },
      });
    }
    expect(
      puedeRegistrarseVerificacion({
        ...base,
        resultado: 'reincidente',
        nota: 'El revisor no firma',
      }).permitido,
    ).toBe(true);
  });

  it('solo el auditor dueño', () => {
    expect(puedeRegistrarseVerificacion({ ...base, actorEsDueno: false })).toEqual({
      permitido: false,
      rechazo: { codigo: 'NO_CORRESPONDE' },
    });
  });

  it('solo con el hallazgo completado y una verificación pendiente', () => {
    expect(puedeRegistrarseVerificacion({ ...base, estadoHallazgo: 'en_curso' })).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'en_curso' },
    });
    expect(puedeRegistrarseVerificacion({ ...base, verificacionPendiente: false }).permitido).toBe(
      false,
    );
    // Un hallazgo de riesgo asumido no tiene verificación que registrar.
    expect(
      puedeRegistrarseVerificacion({ ...base, estadoHallazgo: 'riesgo_asumido' }).permitido,
    ).toBe(false);
  });
});

describe('estaVencidaLaVerificacion', () => {
  it('vence el día indicado, inclusive', () => {
    expect(estaVencidaLaVerificacion('2027-09-06', '2027-09-05')).toBe(false);
    expect(estaVencidaLaVerificacion('2027-09-06', '2027-09-06')).toBe(true);
    expect(estaVencidaLaVerificacion('2027-09-06', '2028-01-01')).toBe(true);
  });
});

describe('codigoDeReincidencia', () => {
  it('agrega -R al código original', () => {
    expect(codigoDeReincidencia('INT2026-1-05', ['INT2026-1-05'])).toBe('INT2026-1-05-R');
  });

  it('si ya existe, numera: -R2, -R3…', () => {
    expect(codigoDeReincidencia('A-1', ['A-1', 'A-1-R'])).toBe('A-1-R2');
    expect(codigoDeReincidencia('A-1', ['A-1-R', 'A-1-R2'])).toBe('A-1-R3');
  });

  it('ignora los códigos de otros hallazgos', () => {
    expect(codigoDeReincidencia('A-1', ['A-10-R', 'B-1-R'])).toBe('A-1-R');
  });
});
