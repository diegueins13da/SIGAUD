import { describe, expect, it } from 'vitest';
import { nivelDePuntaje, puntajeMaximo, validarEscala, validarNiveles } from './metodologia.js';

const puntos = (cantidad: number) =>
  Array.from({ length: cantidad }, (_, indice) => ({
    valor: indice + 1,
    nombre: `Nivel ${String(indice + 1)}`,
    criterio: '',
  }));

describe('validarEscala', () => {
  it.each([3, 4, 5])('acepta una escala de %i con sus puntos completos', (tamano) => {
    expect(
      validarEscala({ tamano, impacto: puntos(tamano), probabilidad: puntos(tamano) }),
    ).toEqual([]);
  });

  it('rechaza un tamaño que no es 3, 4 ni 5', () => {
    expect(validarEscala({ tamano: 6, impacto: puntos(6), probabilidad: puntos(6) })).toEqual([
      'TAMANO_NO_SOPORTADO',
    ]);
  });

  it('pide exactamente los puntos 1…n en cada eje', () => {
    expect(validarEscala({ tamano: 4, impacto: puntos(3), probabilidad: puntos(4) })).toEqual([
      'PUNTOS_IMPACTO_INCOMPLETOS',
    ]);
    expect(
      validarEscala({
        tamano: 3,
        impacto: puntos(3),
        probabilidad: [...puntos(2), { valor: 2, nombre: 'Repetido', criterio: '' }],
      }),
    ).toEqual(['PUNTOS_PROBABILIDAD_INCOMPLETOS']);
  });
});

describe('validarNiveles (CA-13.1)', () => {
  const nivel = (nombre: string, desdePuntaje: number) => ({ nombre, desdePuntaje });

  it('acepta los niveles por defecto de una escala 5×5', () => {
    expect(
      validarNiveles(5, [
        nivel('Bajo', 1),
        nivel('Medio', 5),
        nivel('Alto', 10),
        nivel('Crítico', 16),
      ]),
    ).toEqual([]);
  });

  it('rechaza umbrales repetidos', () => {
    expect(validarNiveles(5, [nivel('Bajo', 1), nivel('Medio', 5), nivel('Alto', 5)])).toContain(
      'UMBRAL_REPETIDO',
    );
  });

  it('rechaza umbrales mayores a n² o menores a 1', () => {
    expect(validarNiveles(3, [nivel('Bajo', 1), nivel('Alto', 10)])).toContain(
      'UMBRAL_FUERA_DE_RANGO',
    );
    expect(validarNiveles(3, [nivel('Bajo', 1), nivel('Alto', 0)])).toContain(
      'UMBRAL_FUERA_DE_RANGO',
    );
    expect(validarNiveles(3, [nivel('Bajo', 1), nivel('Alto', 9)])).toEqual([]);
  });

  it('exige un nivel que empiece en 1 para que todo puntaje tenga nivel', () => {
    expect(validarNiveles(5, [nivel('Medio', 5), nivel('Alto', 10)])).toContain(
      'FALTA_UMBRAL_INICIAL',
    );
  });

  it('rechaza la lista vacía y los nombres repetidos', () => {
    expect(validarNiveles(5, [])).toEqual(['SIN_NIVELES']);
    expect(validarNiveles(5, [nivel('Bajo', 1), nivel(' bajo ', 5)])).toContain('NOMBRE_REPETIDO');
  });
});

describe('nivelDePuntaje y puntajeMaximo', () => {
  const niveles = [
    { nombre: 'Bajo', desdePuntaje: 1 },
    { nombre: 'Alto', desdePuntaje: 10 },
    { nombre: 'Medio', desdePuntaje: 5 },
  ];

  it('elige el nivel de mayor umbral que no supere el puntaje, sin importar el orden recibido', () => {
    expect(nivelDePuntaje(niveles, 1)?.nombre).toBe('Bajo');
    expect(nivelDePuntaje(niveles, 4)?.nombre).toBe('Bajo');
    expect(nivelDePuntaje(niveles, 5)?.nombre).toBe('Medio');
    expect(nivelDePuntaje(niveles, 25)?.nombre).toBe('Alto');
  });

  it('el puntaje máximo es n²', () => {
    expect(puntajeMaximo(5)).toBe(25);
    expect(puntajeMaximo(3)).toBe(9);
  });
});
