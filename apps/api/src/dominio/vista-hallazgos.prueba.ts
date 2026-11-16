import { describe, expect, it } from 'vitest';
import {
  armarVistaDeHallazgos,
  mediana,
  type HallazgoDeLaVista,
  type ParametrosDeLaVista,
} from './vista-hallazgos.js';

const PARAMETROS: ParametrosDeLaVista = {
  hoy: '2027-06-30',
  diasParaResponder: 10,
  plazoDeCierre: { alto: 90, medio: 180, bajo: 365 },
  metaCumplimiento: 80,
};

let contador = 0;
const hallazgo = (extra: Partial<HallazgoDeLaVista>): HallazgoDeLaVista => {
  contador += 1;
  return {
    id: `h${String(contador)}`,
    estado: 'en_curso',
    riesgo: 'medio',
    area: 'Tesorería',
    emitidoEl: '2027-01-01',
    respondidoEl: null,
    fechaCompromiso: '2027-12-01',
    fechaCompromisoOriginal: '2027-12-01',
    cerradoEl: null,
    reprogramaciones: 0,
    esReincidencia: false,
    ...extra,
  };
};

describe('mediana', () => {
  it('toma el valor central y promedia los dos centrales si son pares', () => {
    expect(mediana([5, 1, 3])).toBe(3);
    expect(mediana([1, 2, 3, 10])).toBe(3);
  });
});

describe('armarVistaDeHallazgos', () => {
  it('sin hallazgos no inventa cifras ni conclusiones', () => {
    const vista = armarVistaDeHallazgos([], PARAMETROS);
    expect(vista.respuesta).toEqual([]);
    expect(vista.conclusiones).toEqual([]);
    expect(vista.reincidencia).toEqual({ reincidentes: 0, total: 0 });
  });

  it('el tiempo de respuesta es la mediana por área y marca la muestra insuficiente y lo que pasa la regla', () => {
    const vista = armarVistaDeHallazgos(
      [
        ...[4, 6, 30].map((dias) =>
          hallazgo({
            area: 'Crédito',
            respondidoEl: `2027-01-${String(1 + dias).padStart(2, '0')}`,
          }),
        ),
        hallazgo({ area: 'Tesorería', respondidoEl: '2027-01-30' }),
        hallazgo({ area: 'Tesorería' }),
      ],
      PARAMETROS,
    );
    expect(vista.respuesta).toEqual([
      { nombre: 'Tesorería', casos: 1, medianaDias: 29, suficiente: false, fueraDeMeta: true },
      { nombre: 'Crédito', casos: 3, medianaDias: 6, suficiente: true, fueraDeMeta: false },
    ]);
    // Una sola respuesta no es una muestra: no genera conclusión.
    expect(vista.conclusiones.join(' ')).not.toContain('tardan');
  });

  it('el cierre se mide por riesgo contra el plazo máximo configurado', () => {
    const cerrado = (riesgo: 'alto' | 'bajo', hasta: string) =>
      hallazgo({ riesgo, estado: 'completado', cerradoEl: hasta });
    const vista = armarVistaDeHallazgos(
      [
        cerrado('alto', '2027-05-01'), // 120 días
        cerrado('alto', '2027-05-11'), // 130
        cerrado('alto', '2027-04-01'), // 90
        cerrado('bajo', '2027-02-01'),
      ],
      PARAMETROS,
    );
    const alto = vista.cierre.find((fila) => fila.riesgo === 'alto');
    expect(alto).toMatchObject({
      casos: 3,
      medianaDias: 120,
      plazoMaximo: 90,
      fueraDelPlazo: 2,
      suficiente: true,
    });
    expect(vista.cierre.find((fila) => fila.riesgo === 'bajo')?.suficiente).toBe(false);
    expect(vista.conclusiones).toContain(
      'El cierre de los hallazgos de riesgo alto supera, en mediana, el plazo máximo configurado.',
    );
  });

  it('el cumplimiento cuenta lo exigible por área y la meta sale de la configuración', () => {
    const vencido = (area: string) => hallazgo({ area, fechaCompromiso: '2027-03-01' });
    const vista = armarVistaDeHallazgos(
      [vencido('Crédito'), vencido('Crédito'), vencido('Crédito'), hallazgo({ area: 'Tesorería' })],
      PARAMETROS,
    );
    const credito = vista.cumplimiento.find((fila) => fila.clave === 'area:Crédito');
    expect(credito).toMatchObject({ exigibles: 3, cumplen: 0, porcentaje: 0, suficiente: true });
    // Lo que corre dentro de plazo no es exigible todavía.
    expect(vista.cumplimiento.find((fila) => fila.clave === 'area:Tesorería')).toBeUndefined();
    expect(vista.conclusiones).toContain(
      '1 área cumple sus fechas compromiso por debajo de la meta de 80 % (Crédito).',
    );
    const sinMeta = armarVistaDeHallazgos(
      [vencido('Crédito'), vencido('Crédito'), vencido('Crédito')],
      { ...PARAMETROS, metaCumplimiento: null },
    );
    expect(sinMeta.conclusiones.join(' ')).not.toContain('meta');
  });

  it('las reprogramaciones se cuentan por área con el mayor corrimiento', () => {
    const vista = armarVistaDeHallazgos(
      [
        hallazgo({
          area: 'Crédito',
          reprogramaciones: 2,
          fechaCompromisoOriginal: '2027-06-01',
          fechaCompromiso: '2027-10-04',
        }),
        hallazgo({ area: 'Crédito' }),
        hallazgo({ area: 'Tesorería' }),
      ],
      PARAMETROS,
    );
    expect(vista.reprogramaciones).toEqual([
      { nombre: 'Crédito', emitidos: 2, reprogramados: 1, veces: 2, mayorCorrimientoDias: 125 },
    ]);
    expect(vista.conclusiones).toContain('1 área acumula 2 reprogramaciones o más (Crédito).');
  });

  it('la concentración cuenta solo lo abierto, por área y riesgo, con lo más grave primero', () => {
    const vista = armarVistaDeHallazgos(
      [
        hallazgo({ area: 'Crédito', riesgo: 'bajo' }),
        hallazgo({ area: 'Crédito', riesgo: 'bajo' }),
        hallazgo({ area: 'Tesorería', riesgo: 'alto' }),
        hallazgo({ area: 'Tesorería', estado: 'completado', cerradoEl: '2027-02-01' }),
      ],
      PARAMETROS,
    );
    expect(vista.concentracion).toEqual([
      { nombre: 'Tesorería', alto: 1, medio: 0, bajo: 0, total: 1 },
      { nombre: 'Crédito', alto: 0, medio: 0, bajo: 2, total: 2 },
    ]);
  });

  it('la reincidencia cuenta los hallazgos que repiten uno anterior', () => {
    const vista = armarVistaDeHallazgos(
      [hallazgo({ esReincidencia: true }), hallazgo({})],
      PARAMETROS,
    );
    expect(vista.reincidencia).toEqual({ reincidentes: 1, total: 2 });
    expect(vista.conclusiones).toContain('1 hallazgo es reincidencia de uno anterior.');
  });
});
