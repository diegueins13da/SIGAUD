import { describe, expect, it } from 'vitest';
import {
  evaluarCobertura,
  evaluarOrden,
  nivelesObligatorios,
  ordenSugerido,
  puntajeDeRiesgo,
  type ActividadDelPlan,
  type UnidadDeRiesgo,
} from './reglas-plan.js';

const NIVELES = [
  { nombre: 'Bajo', desdePuntaje: 1 },
  { nombre: 'Medio', desdePuntaje: 5 },
  { nombre: 'Alto', desdePuntaje: 10 },
  { nombre: 'Crítico', desdePuntaje: 16 },
];

const unidad = (
  codigo: string,
  impacto: number,
  probabilidad: number,
  justificacion = '',
): UnidadDeRiesgo => ({
  codigo,
  nombre: `Unidad ${codigo}`,
  impacto,
  probabilidad,
  justificacionSinTrabajo: justificacion,
});
const trabajo = (
  codigoUnidad: string | null,
  meses: number[],
  tipo = 'basada_en_riesgo',
): ActividadDelPlan => ({
  codigoUnidad,
  tipo,
  meses,
});

// U1 = 25 (Crítico), U2 = 20 (Crítico), U3 = 12 (Alto), U4 = 6 (Medio), U5 = 2 (Bajo)
const UNIDADES = [
  unidad('U5', 1, 2),
  unidad('U3', 3, 4),
  unidad('U1', 5, 5),
  unidad('U4', 2, 3),
  unidad('U2', 4, 5),
];

describe('puntajeDeRiesgo y nivelesObligatorios', () => {
  it('el puntaje es impacto × probabilidad', () => {
    expect(puntajeDeRiesgo({ impacto: 4, probabilidad: 5 })).toBe(20);
  });

  it('toma los N niveles de mayor umbral, sin importar el orden recibido', () => {
    expect(nivelesObligatorios([...NIVELES].reverse(), 2).map((nivel) => nivel.nombre)).toEqual([
      'Crítico',
      'Alto',
    ]);
    expect(nivelesObligatorios(NIVELES, 1).map((nivel) => nivel.nombre)).toEqual(['Crítico']);
    expect(nivelesObligatorios(NIVELES, 10)).toHaveLength(4);
    expect(nivelesObligatorios(NIVELES, 0)).toEqual([]);
  });
});

describe('evaluarCobertura (los dos niveles más altos son obligatorios)', () => {
  it('las unidades Crítico y Alto son obligatorias, de mayor a menor puntaje', () => {
    const resultado = evaluarCobertura(UNIDADES, [], NIVELES, 2);
    expect(
      resultado.obligatorias.map((u) => `${u.codigo}:${String(u.puntaje)}:${u.nivel ?? ''}`),
    ).toEqual(['U1:25:Crítico', 'U2:20:Crítico', 'U3:12:Alto']);
  });

  it('una unidad obligatoria sin actividad ni justificación bloquea; con justificación solo advierte', () => {
    const unidades = [
      unidad('U1', 5, 5),
      unidad('U2', 4, 5, 'Se audita en el plan 2028 por rotación del equipo'),
      unidad('U3', 3, 4),
    ];
    const resultado = evaluarCobertura(unidades, [trabajo('U3', [4])], NIVELES, 2);
    expect(resultado.sinActividad.map((u) => u.codigo)).toEqual(['U1', 'U2']);
    expect(resultado.sinJustificar.map((u) => u.codigo)).toEqual(['U1']);
  });

  it('una justificación en blanco no cuenta', () => {
    const resultado = evaluarCobertura([unidad('U1', 5, 5, '   ')], [], NIVELES, 1);
    expect(resultado.sinJustificar.map((u) => u.codigo)).toEqual(['U1']);
  });

  it('cualquier tipo de trabajo cubre la unidad', () => {
    const resultado = evaluarCobertura(
      [unidad('U1', 5, 5)],
      [trabajo('U1', [2], 'solicitud_direccion')],
      NIVELES,
      2,
    );
    expect(resultado.sinActividad).toEqual([]);
  });

  it('las unidades de menor riesgo pueden quedar sin actividad', () => {
    const resultado = evaluarCobertura(
      UNIDADES,
      [trabajo('U1', [1]), trabajo('U2', [2]), trabajo('U3', [3])],
      NIVELES,
      2,
    );
    expect(resultado.sinActividad).toEqual([]);
    expect(resultado.sinJustificar).toEqual([]);
  });

  it('con un solo nivel obligatorio solo exige el más alto', () => {
    expect(evaluarCobertura(UNIDADES, [], NIVELES, 1).obligatorias.map((u) => u.codigo)).toEqual([
      'U1',
      'U2',
    ]);
  });
});

describe('evaluarOrden (orden sugerido)', () => {
  it('no avisa si lo de mayor riesgo empieza primero', () => {
    const actividades = [
      trabajo('U1', [1, 2]),
      trabajo('U2', [3]),
      trabajo('U3', [5]),
      trabajo('U4', [9]),
    ];
    expect(evaluarOrden(UNIDADES, actividades)).toEqual([]);
  });

  it('avisa cuando una unidad de menor riesgo empieza antes que una de mayor riesgo', () => {
    const actividades = [
      trabajo('U4', [2]),
      trabajo('U5', [1]),
      trabajo('U1', [6]),
      trabajo('U2', [3]),
    ];
    const advertencias = evaluarOrden(UNIDADES, actividades);
    expect(advertencias.map((a) => a.codigoUnidad)).toEqual(['U1', 'U2', 'U4']);
    expect(advertencias[0]?.anteriores.map((a) => a.codigoUnidad)).toEqual(['U5', 'U4', 'U2']);
    expect(advertencias[1]?.anteriores.map((a) => a.codigoUnidad)).toEqual(['U5', 'U4']);
    // U4 (puntaje 6) también tiene delante a U5 (puntaje 2), que empieza en el mes 1.
    expect(advertencias[2]?.anteriores.map((a) => a.codigoUnidad)).toEqual(['U5']);
  });

  it('un mismo puntaje o un mismo mes de inicio no es una advertencia', () => {
    const iguales = [unidad('A', 4, 4), unidad('B', 2, 8)];
    expect(evaluarOrden(iguales, [trabajo('A', [5]), trabajo('B', [1])])).toEqual([]);
    expect(evaluarOrden(UNIDADES, [trabajo('U1', [3]), trabajo('U5', [3])])).toEqual([]);
  });

  it('los trabajos normativos, continuos y de la dirección no entran en la comparación', () => {
    const actividades = [
      trabajo(null, [1], 'normativa'),
      trabajo('U5', [1], 'continua'),
      trabajo('U4', [1], 'solicitud_direccion'),
      trabajo('U1', [8]),
    ];
    expect(evaluarOrden(UNIDADES, actividades)).toEqual([]);
  });

  it('toma el primer mes de un trabajo que dura varios meses', () => {
    const advertencias = evaluarOrden(UNIDADES, [trabajo('U1', [7, 8, 9]), trabajo('U4', [8, 9])]);
    expect(advertencias).toEqual([]);
    expect(evaluarOrden(UNIDADES, [trabajo('U1', [9]), trabajo('U4', [8, 9])])).toHaveLength(1);
  });
});

describe('ordenSugerido', () => {
  it('ordena de mayor a menor riesgo y muestra el mes de inicio o que no está programada', () => {
    const ranking = ordenSugerido(UNIDADES, [trabajo('U1', [4, 5]), trabajo('U3', [2])], NIVELES);
    expect(ranking.map((u) => [u.codigo, u.mesInicio])).toEqual([
      ['U1', 4],
      ['U2', null],
      ['U3', 2],
      ['U4', null],
      ['U5', null],
    ]);
    expect(ranking[0]).toMatchObject({ puntaje: 25, nivel: 'Crítico' });
  });
});
