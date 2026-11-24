import { describe, expect, it } from 'vitest';
import {
  claveDeArea,
  estadoDeLaSuplencia,
  hastaDelTitularAnterior,
  periodoEsValido,
  periodosSeSolapan,
  puedeEliminarseElCargo,
  sugerenciaYaExiste,
} from './cargo.js';

describe('catálogo de áreas sugeridas', () => {
  it('compara sin mayúsculas, tildes ni espacios de más', () => {
    expect(claveDeArea('  Tecnología   de la Información ')).toBe('tecnologia de la informacion');
  });

  const contabilidad = { nombre: 'Contabilidad', denominacion: 'Contador General' };

  it('una sugerencia ya existe si hay un cargo con su nombre', () => {
    expect(sugerenciaYaExiste(['contabilidad'], contabilidad)).toBe(true);
    expect(sugerenciaYaExiste(['CONTABILIDAD '], contabilidad)).toBe(true);
  });

  it('también existe si hay un cargo con el nombre habitual de su puesto', () => {
    expect(sugerenciaYaExiste(['Contador General'], contabilidad)).toBe(true);
  });

  it('no existe si ningún cargo se le parece', () => {
    expect(sugerenciaYaExiste(['Tesorería', 'Cobranzas'], contabilidad)).toBe(false);
    expect(sugerenciaYaExiste([], contabilidad)).toBe(false);
  });
});

describe('hastaDelTitularAnterior', () => {
  it('es el día anterior al que empieza el nuevo', () => {
    expect(hastaDelTitularAnterior('2027-03-10', '2026-01-01')).toBe('2027-03-09');
  });

  it('nunca queda antes del inicio del propio titular que se va', () => {
    expect(hastaDelTitularAnterior('2027-03-10', '2027-03-10')).toBe('2027-03-10');
    expect(hastaDelTitularAnterior('2027-03-01', '2027-03-10')).toBe('2027-03-10');
  });
});

describe('suplencias', () => {
  it('un periodo con la fecha final antes de la inicial no es válido', () => {
    expect(periodoEsValido({ desde: '2027-03-01', hasta: '2027-03-31' })).toBe(true);
    expect(periodoEsValido({ desde: '2027-03-10', hasta: '2027-03-09' })).toBe(false);
  });

  it('dos periodos que comparten un día se solapan, aunque sea el borde', () => {
    const base = { desde: '2027-03-01', hasta: '2027-03-31' };
    expect(periodosSeSolapan(base, { desde: '2027-03-31', hasta: '2027-04-10' })).toBe(true);
    expect(periodosSeSolapan(base, { desde: '2027-04-01', hasta: '2027-04-10' })).toBe(false);
    expect(periodosSeSolapan(base, { desde: '2027-03-10', hasta: '2027-03-12' })).toBe(true);
  });

  it('dice si la suplencia está vigente, próxima o vencida', () => {
    const periodo = { desde: '2027-03-10', hasta: '2027-03-20' };
    expect(estadoDeLaSuplencia(periodo, '2027-03-05')).toBe('proxima');
    expect(estadoDeLaSuplencia(periodo, '2027-03-10')).toBe('vigente');
    expect(estadoDeLaSuplencia(periodo, '2027-03-20')).toBe('vigente');
    expect(estadoDeLaSuplencia(periodo, '2027-03-21')).toBe('vencida');
  });
});

describe('puedeEliminarseElCargo', () => {
  it('solo un cargo sin ningún hallazgo se elimina', () => {
    expect(puedeEliminarseElCargo(0)).toBe(true);
    expect(puedeEliminarseElCargo(1)).toBe(false);
  });
});
