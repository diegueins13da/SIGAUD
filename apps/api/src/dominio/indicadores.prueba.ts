import { describe, expect, it } from 'vitest';
import {
  abiertosAl,
  cumplimientoDeFechas,
  cumplimientoPaarALaFecha,
  cuellosDeDecision,
  semaforoDe,
  serieDeAbiertos,
  sumarDias,
  vencidosAl,
} from './indicadores.js';
import type { HallazgoParaTablero } from './tablero.js';

const hallazgo = (extra: Partial<HallazgoParaTablero>): HallazgoParaTablero => ({
  estado: 'en_curso',
  riesgo: 'medio',
  cargoId: 'a',
  fechaCompromiso: '2027-06-01',
  cerradoEl: null,
  creadoEl: '2027-01-10',
  enEstadoDesde: null,
  ...extra,
});

describe('semaforoDe', () => {
  it('sin valor no hay dato y sin meta no hay semáforo', () => {
    expect(semaforoDe(null, 80, '>=')).toBe('sin_dato');
    expect(semaforoDe(50, null, null)).toBe('sin_meta');
  });

  it('con «más es mejor» cumple quien llega a la meta; hasta 10 % por debajo es atención', () => {
    expect(semaforoDe(80, 80, '>=')).toBe('verde');
    expect(semaforoDe(72, 80, '>=')).toBe('amarillo');
    expect(semaforoDe(71, 80, '>=')).toBe('rojo');
  });

  it('con «menos es mejor» cumple quien no supera la meta; hasta 10 % por encima es atención', () => {
    expect(semaforoDe(10, 10, '<=')).toBe('verde');
    expect(semaforoDe(11, 10, '<=')).toBe('amarillo');
    expect(semaforoDe(12, 10, '<=')).toBe('rojo');
  });
});

describe('abiertosAl y serieDeAbiertos', () => {
  const lista = [
    hallazgo({ creadoEl: '2027-01-10' }),
    hallazgo({ creadoEl: '2027-02-15' }),
    hallazgo({ creadoEl: '2027-02-20', estado: 'completado', cerradoEl: '2027-03-05' }),
    hallazgo({ creadoEl: '2027-03-08' }),
  ];

  it('cuenta lo que ya existía y todavía no estaba cerrado ese día', () => {
    expect(abiertosAl(lista, '2027-01-31')).toBe(1);
    expect(abiertosAl(lista, '2027-02-28')).toBe(3);
    expect(abiertosAl(lista, '2027-03-05')).toBe(2);
    expect(abiertosAl(lista, '2027-03-10')).toBe(3);
  });

  it('un cierre sin fecha conocida no se cuenta como abierto ni cerrado a medias: se trata como ya cerrado', () => {
    const sinFecha = [hallazgo({ estado: 'completado', cerradoEl: null, creadoEl: '2027-01-01' })];
    expect(abiertosAl(sinFecha, '2027-03-10')).toBe(0);
  });

  it('la serie termina en el mes de hoy y el último punto llega hasta hoy', () => {
    const serie = serieDeAbiertos(lista, '2027-03-10', 3);
    expect(serie).toEqual([
      { mes: '2027-01', abiertos: 1, vencidos: 0 },
      { mes: '2027-02', abiertos: 3, vencidos: 0 },
      { mes: '2027-03', abiertos: 3, vencidos: 0 },
    ]);
  });
});

describe('sumarDias', () => {
  it('cruza el fin de mes y de año', () => {
    expect(sumarDias('2027-03-10', -30)).toBe('2027-02-08');
    expect(sumarDias('2026-12-20', 20)).toBe('2027-01-09');
  });
});

describe('cumplimientoDeFechas (Q-12)', () => {
  it('cuenta solo lo exigible: lo completado y lo que ya pasó su fecha; lo que corre a tiempo no entra', () => {
    const resultado = cumplimientoDeFechas(
      [
        hallazgo({ fechaCompromiso: '2027-06-01' }),
        hallazgo({ fechaCompromiso: '2027-03-01' }),
        hallazgo({ estado: 'completado', fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-01' }),
        hallazgo({ estado: 'completado', fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-20' }),
        hallazgo({ estado: 'esperando_respuesta', fechaCompromiso: null }),
      ],
      '2027-03-10',
    );
    expect(resultado).toEqual({ cumplen: 1, exigibles: 3, porcentaje: 33 });
  });

  it('sin nada exigible el porcentaje no existe', () => {
    expect(cumplimientoDeFechas([hallazgo({})], '2027-03-10').porcentaje).toBeNull();
  });
});

describe('cuellosDeDecision', () => {
  it('mide cuánto llevan esperando los hallazgos que esperan una decisión y marca los estancados', () => {
    const resultado = cuellosDeDecision(
      [
        hallazgo({ estado: 'plan_por_aprobar_auditor', enEstadoDesde: '2027-03-05' }),
        hallazgo({ estado: 'plan_por_aprobar_auditor', enEstadoDesde: '2026-12-10' }),
        hallazgo({ estado: 'riesgo_por_aprobar_gerencia', enEstadoDesde: '2027-02-01' }),
        hallazgo({ estado: 'en_curso', enEstadoDesde: '2026-01-01' }),
      ],
      '2027-03-10',
      15,
    );
    expect(resultado.total).toBe(3);
    expect(resultado.estancados).toBe(2);
    expect(resultado.masAntiguoDias).toBe(90);
    expect(
      resultado.porEstado.map((fila) => [fila.estado, fila.cantidad, fila.estancados]),
    ).toEqual([
      ['plan_por_aprobar_auditor', 2, 1],
      ['riesgo_por_aprobar_gerencia', 1, 1],
    ]);
  });

  it('sin fecha del último movimiento no se inventa una espera', () => {
    const resultado = cuellosDeDecision(
      [hallazgo({ estado: 'discrepancia', enEstadoDesde: null })],
      '2027-03-10',
      15,
    );
    expect(resultado).toMatchObject({ total: 1, estancados: 0, masAntiguoDias: 0 });
  });
});

describe('cumplimientoPaarALaFecha', () => {
  const actividades = [
    { codigo: 'U1', nombre: 'Crédito', estado: 'ejecutada', meses: [1, 2] },
    { codigo: 'U2', nombre: 'Captaciones', estado: 'ejecutada', meses: [3] },
    { codigo: 'U3', nombre: 'Tesorería', estado: 'en_ejecucion', meses: [2, 3] },
    { codigo: 'U4', nombre: 'Riesgos', estado: 'planificada', meses: [8] },
    { codigo: 'U5', nombre: 'Continuo', estado: 'planificada', meses: [] },
  ];

  it('mide contra lo que ya debía estar hecho y no contra el año completo', () => {
    const resultado = cumplimientoPaarALaFecha(actividades, 3);
    expect(resultado.planificadas).toBe(3);
    expect(resultado.ejecutadas).toBe(2);
    expect(resultado.porcentaje).toBe(67);
    expect(resultado.atrasadas).toEqual([{ codigo: 'U3', nombre: 'Tesorería', mes: 3 }]);
    expect(resultado.vigentes).toBe(5);
    expect(resultado.ejecutadasEnElAnio).toBe(2);
  });

  it('antes de que venza el primer trabajo no hay porcentaje', () => {
    expect(cumplimientoPaarALaFecha(actividades, 0).porcentaje).toBeNull();
  });
});

describe('vencidosAl', () => {
  it('cuenta los abiertos cuya fecha compromiso ya había pasado ese día, no los cerrados ni los que vencen después', () => {
    const lista = [
      hallazgo({ creadoEl: '2027-01-10', fechaCompromiso: '2027-02-01' }),
      hallazgo({ creadoEl: '2027-01-10', fechaCompromiso: '2027-03-20' }),
      hallazgo({
        creadoEl: '2027-01-10',
        fechaCompromiso: '2027-02-01',
        estado: 'completado',
        cerradoEl: '2027-02-10',
      }),
    ];
    expect(vencidosAl(lista, '2027-03-01')).toBe(1);
    expect(vencidosAl(lista, '2027-01-20')).toBe(0);
  });
});
