import { describe, expect, it } from 'vitest';
import { resumenDelArea, resumenDelAuditor, type HallazgoPersonal } from './resumen-personal.js';

const HOY = '2027-03-10';

let n = 0;
const hallazgo = (extra: Partial<HallazgoPersonal>): HallazgoPersonal => {
  n += 1;
  return {
    id: `h${String(n)}`,
    codigo: `INF-${String(n)}`,
    titulo: 'Título',
    estado: 'en_curso',
    fechaCompromiso: '2027-06-01',
    cerradoEl: null,
    reprogramaciones: 0,
    enEstadoDesde: '2027-03-01',
    ...extra,
  };
};

describe('resumenDelAuditor', () => {
  it('cuenta lo abierto por estado con los días del más antiguo y deja fuera lo cerrado', () => {
    const resumen = resumenDelAuditor(
      [
        hallazgo({ estado: 'en_curso', enEstadoDesde: '2027-02-01' }),
        hallazgo({ estado: 'en_curso', enEstadoDesde: '2027-03-05' }),
        hallazgo({ estado: 'plan_por_aprobar_auditor', enEstadoDesde: '2027-03-08' }),
        hallazgo({ estado: 'completado', cerradoEl: '2027-02-01' }),
      ],
      HOY,
    );
    expect(resumen.total).toBe(3);
    expect(resumen.porEstado).toEqual([
      { estado: 'plan_por_aprobar_auditor', cantidad: 1, masAntiguoDias: 2 },
      { estado: 'en_curso', cantidad: 2, masAntiguoDias: 37 },
    ]);
  });

  it('sin hallazgos devuelve ceros', () => {
    expect(resumenDelAuditor([], HOY)).toEqual({ total: 0, porEstado: [] });
  });
});

describe('resumenDelArea', () => {
  it('ordena los compromisos por días restantes, con negativos si ya vencieron, y dice quién aprueba la siguiente reprogramación', () => {
    const resumen = resumenDelArea(
      [
        hallazgo({ codigo: 'A', fechaCompromiso: '2027-04-10' }),
        hallazgo({ codigo: 'B', fechaCompromiso: '2027-03-01', reprogramaciones: 1 }),
        hallazgo({ codigo: 'C', fechaCompromiso: '2027-05-01', reprogramaciones: 2 }),
        hallazgo({ codigo: 'D', estado: 'esperando_respuesta', fechaCompromiso: null }),
      ],
      HOY,
    );
    expect(
      resumen.compromisos.map((c) => [
        c.codigo,
        c.diasRestantes,
        c.reprogramaciones,
        c.siguienteAprueba,
      ]),
    ).toEqual([
      ['B', -9, 1, 'jefatura'],
      ['A', 31, 0, 'auditor'],
      ['C', 52, 2, 'gerencia'],
    ]);
  });

  it('el cumplimiento histórico cuenta solo lo exigible: cerrado a tiempo o ya vencido', () => {
    const resumen = resumenDelArea(
      [
        hallazgo({ estado: 'completado', fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-01' }),
        hallazgo({ estado: 'completado', fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-20' }),
        hallazgo({ estado: 'en_curso', fechaCompromiso: '2027-01-15' }),
        hallazgo({ estado: 'en_curso', fechaCompromiso: '2027-09-01' }),
      ],
      HOY,
    );
    expect(resumen.cumplimiento).toEqual({ cumplen: 1, exigibles: 3, porcentaje: 33 });
  });

  it('sin nada exigible no hay porcentaje', () => {
    expect(resumenDelArea([], HOY).cumplimiento).toEqual({
      cumplen: 0,
      exigibles: 0,
      porcentaje: null,
    });
  });
});
