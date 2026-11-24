import { describe, expect, it } from 'vitest';
import {
  cargoQueCubre,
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

  it('«jefa» y «jefe» son el mismo puesto', () => {
    expect(claveDeArea('Jefa de Cobranzas')).toBe(claveDeArea('Jefe de Cobranzas'));
  });

  const contabilidad = { nombre: 'Contabilidad', denominacion: 'Contador General' };
  const cargo = (area: string, denominacion = '') => ({ area, denominacion });

  it('una sugerencia ya existe si hay un cargo con su nombre', () => {
    expect(sugerenciaYaExiste([cargo('contabilidad')], contabilidad)).toBe(true);
    expect(sugerenciaYaExiste([cargo('CONTABILIDAD ')], contabilidad)).toBe(true);
  });

  it('también existe si hay un cargo con el nombre habitual de su puesto', () => {
    expect(sugerenciaYaExiste([cargo('Contador General')], contabilidad)).toBe(true);
  });

  it('o si el puesto de un cargo con otro nombre es el de la sugerencia: no se ofrece una segunda área para lo mismo', () => {
    const tecnologia = {
      nombre: 'Tecnología de la Información',
      denominacion: 'Jefe de Tecnología',
    };
    expect(sugerenciaYaExiste([cargo('Jefatura de TI', 'Jefe de Tecnología')], tecnologia)).toBe(
      true,
    );
    const cobranzas = { nombre: 'Cobranzas', denominacion: 'Jefe de Cobranzas' };
    expect(
      sugerenciaYaExiste([cargo('Jefatura de Cobranzas', 'Jefa de Cobranzas')], cobranzas),
    ).toBe(true);
  });

  it('no existe si ningún cargo se le parece', () => {
    expect(sugerenciaYaExiste([cargo('Tesorería'), cargo('Cobranzas')], contabilidad)).toBe(false);
    expect(sugerenciaYaExiste([], contabilidad)).toBe(false);
  });

  it('un cargo sin puesto no cubre nada por tener el puesto vacío', () => {
    expect(sugerenciaYaExiste([cargo('Tesorería', '')], { nombre: 'X', denominacion: '' })).toBe(
      false,
    );
  });

  it('cargoQueCubre devuelve el cargo que ya cubre la sugerencia', () => {
    const jefatura = cargo('Jefatura de TI', 'Jefe de Tecnología');
    expect(
      cargoQueCubre([cargo('Tesorería'), jefatura], {
        nombre: 'Tecnología de la Información',
        denominacion: 'Jefe de Tecnología',
      }),
    ).toBe(jefatura);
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
