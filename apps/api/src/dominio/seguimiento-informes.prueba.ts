import { describe, expect, it } from 'vitest';
import { acusesPendientes, informesEnProceso } from './seguimiento-informes.js';

describe('informesEnProceso', () => {
  it('cuenta por etapa con la edad del más antiguo y omite las etapas vacías', () => {
    const resumen = informesEnProceso(
      [
        { estado: 'borrador', creadoEl: '2027-03-01' },
        { estado: 'borrador', creadoEl: '2027-02-01' },
        { estado: 'en_revision', creadoEl: '2027-01-20' },
        { estado: 'emitido', creadoEl: '2026-12-01' },
      ],
      '2027-03-10',
    );
    expect(resumen).toEqual({
      total: 3,
      masAntiguoDias: 49,
      porEtapa: [
        { estado: 'borrador', cantidad: 2, masAntiguoDias: 37 },
        { estado: 'en_revision', cantidad: 1, masAntiguoDias: 49 },
      ],
    });
  });

  it('sin informes en proceso devuelve ceros', () => {
    expect(informesEnProceso([], '2027-03-10')).toEqual({
      total: 0,
      masAntiguoDias: 0,
      porEtapa: [],
    });
  });
});

describe('acusesPendientes', () => {
  it('cuenta lo que falta y desde cuándo, solo con los pendientes', () => {
    expect(
      acusesPendientes(
        [
          { emitidoEl: '2027-01-01', acusado: false },
          { emitidoEl: '2027-03-01', acusado: false },
          { emitidoEl: '2026-10-01', acusado: true },
        ],
        '2027-03-10',
      ),
    ).toEqual({ total: 3, pendientes: 2, masAntiguoDias: 68 });
  });

  it('si todo está acusado, no hay espera', () => {
    expect(acusesPendientes([{ emitidoEl: '2026-10-01', acusado: true }], '2027-03-10')).toEqual({
      total: 1,
      pendientes: 0,
      masAntiguoDias: 0,
    });
  });
});
