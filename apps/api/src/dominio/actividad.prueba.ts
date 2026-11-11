import { describe, expect, it } from 'vitest';
import { camposInvalidosDeActividad, codigoParaActividad } from './actividad.js';

describe('camposInvalidosDeActividad', () => {
  it('una actividad basada en riesgo exige unidad', () => {
    expect(
      camposInvalidosDeActividad({
        tipo: 'basada_en_riesgo',
        codigoUnidad: null,
        solicitadaPor: null,
      }),
    ).toEqual({ codigoUnidad: 'REQUERIDO' });
    expect(
      camposInvalidosDeActividad({
        tipo: 'basada_en_riesgo',
        codigoUnidad: 'U1',
        solicitadaPor: null,
      }),
    ).toEqual({});
  });

  it('una solicitud de la dirección exige quién la pidió, aunque tenga unidad', () => {
    expect(
      camposInvalidosDeActividad({
        tipo: 'solicitud_direccion',
        codigoUnidad: null,
        solicitadaPor: null,
      }),
    ).toEqual({ solicitadaPor: 'REQUERIDO' });
    expect(
      camposInvalidosDeActividad({
        tipo: 'solicitud_direccion',
        codigoUnidad: null,
        solicitadaPor: '  ',
      }),
    ).toEqual({ solicitadaPor: 'REQUERIDO' });
    expect(
      camposInvalidosDeActividad({
        tipo: 'solicitud_direccion',
        codigoUnidad: null,
        solicitadaPor: 'Gerencia General',
      }),
    ).toEqual({});
  });

  it('las normativas y las continuas pueden tener o no unidad', () => {
    for (const tipo of ['normativa', 'continua'] as const) {
      expect(camposInvalidosDeActividad({ tipo, codigoUnidad: null, solicitadaPor: null })).toEqual(
        {},
      );
      expect(camposInvalidosDeActividad({ tipo, codigoUnidad: 'U2', solicitadaPor: null })).toEqual(
        {},
      );
    }
  });
});

describe('datos de la solicitud en otros tipos (CA-01.9)', () => {
  it('quién la pidió y la fecha se rechazan si el tipo no es solicitud de la dirección', () => {
    expect(
      camposInvalidosDeActividad({
        tipo: 'normativa',
        codigoUnidad: null,
        solicitadaPor: 'Gerencia',
        fechaSolicitud: '2026-10-01',
      }),
    ).toEqual({ solicitadaPor: 'NO_APLICA', fechaSolicitud: 'NO_APLICA' });
  });

  it('vacíos, no molestan', () => {
    expect(
      camposInvalidosDeActividad({
        tipo: 'continua',
        codigoUnidad: null,
        solicitadaPor: ' ',
        fechaSolicitud: null,
      }),
    ).toEqual({});
  });
});

describe('codigoParaActividad', () => {
  it('usa el código de la unidad si está libre', () => {
    expect(codigoParaActividad({ tipo: 'basada_en_riesgo', codigoUnidad: 'U4' }, new Set())).toBe(
      'U4',
    );
  });

  it('si el código de la unidad ya se usó, cae al prefijo del tipo', () => {
    expect(
      codigoParaActividad({ tipo: 'basada_en_riesgo', codigoUnidad: 'U4' }, new Set(['U4'])),
    ).toBe('A1');
  });

  it('usa el prefijo del tipo con el siguiente número libre', () => {
    const usados = new Set(['N1', 'N2', 'N4']);
    expect(codigoParaActividad({ tipo: 'normativa', codigoUnidad: null }, usados)).toBe('N3');
    expect(codigoParaActividad({ tipo: 'solicitud_direccion', codigoUnidad: null }, usados)).toBe(
      'S1',
    );
    expect(codigoParaActividad({ tipo: 'continua', codigoUnidad: null }, usados)).toBe('C1');
  });
});
