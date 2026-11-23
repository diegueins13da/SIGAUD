import type { EstadoHallazgo, RiesgoHallazgo } from '@sigaud/shared';
import { describe, expect, it } from 'vitest';
import { armarPanelArea, type HallazgoParaPanel } from './panel-area.js';

const PARAMETROS = { hoy: '2027-03-10', diasPorVencer: 15 };

function hallazgo(
  codigo: string,
  estado: EstadoHallazgo,
  extra: Partial<HallazgoParaPanel> & { riesgo?: RiesgoHallazgo } = {},
): HallazgoParaPanel {
  return {
    id: `id-${codigo}`,
    codigo,
    titulo: `Título ${codigo}`,
    estado,
    riesgo: 'medio',
    cargoId: 'c1',
    fechaCompromiso: null,
    cerradoEl: null,
    cantidadReprogramaciones: 0,
    emitidoEl: '2027-01-10',
    ...extra,
  };
}

describe('armarPanelArea', () => {
  it('sin hallazgos devuelve todo en cero y sin porcentaje', () => {
    const panel = armarPanelArea([], PARAMETROS, ['Contabilidad']);
    expect(panel.areas).toEqual(['Contabilidad']);
    expect(panel.conteos).toEqual({
      abiertos: 0,
      vencidos: 0,
      porVencer: 0,
      sinPlan: 0,
      completados: 0,
      riesgosAsumidos: 0,
    });
    expect(panel.cumplimiento.porcentaje).toBeNull();
    expect(panel.proximos).toEqual([]);
  });

  it('cuenta vencidos, por vencer y sin plan con la misma regla de alertas', () => {
    const panel = armarPanelArea(
      [
        hallazgo('H1', 'en_curso', { fechaCompromiso: '2027-03-01' }),
        hallazgo('H2', 'en_curso', { fechaCompromiso: '2027-03-20' }),
        hallazgo('H3', 'en_curso', { fechaCompromiso: '2027-08-01' }),
        hallazgo('H4', 'esperando_respuesta'),
        hallazgo('H5', 'completado', { fechaCompromiso: '2027-02-01', cerradoEl: '2027-01-30' }),
      ],
      PARAMETROS,
      [],
    );
    expect(panel.conteos).toMatchObject({
      abiertos: 4,
      vencidos: 1,
      porVencer: 1,
      sinPlan: 1,
      completados: 1,
    });
  });

  it('lista primero lo que vence antes, con los días que faltan o de atraso', () => {
    const panel = armarPanelArea(
      [
        hallazgo('H1', 'en_curso', { fechaCompromiso: '2027-04-10' }),
        hallazgo('H2', 'en_curso', { fechaCompromiso: '2027-03-01' }),
        hallazgo('H3', 'en_curso', { fechaCompromiso: '2027-03-15' }),
      ],
      PARAMETROS,
      [],
    );
    expect(panel.proximos.map((h) => [h.codigo, h.diasRestantes, h.alerta])).toEqual([
      ['H2', -9, 'vencido'],
      ['H3', 5, 'por_vencer'],
      ['H1', 31, 'en_plazo'],
    ]);
  });

  it('limita las listas a 8 y ordena lo que espera respuesta del más antiguo al más reciente', () => {
    const muchos = Array.from({ length: 12 }, (_, i) =>
      hallazgo(`H${String(i + 1).padStart(2, '0')}`, 'esperando_respuesta', {
        emitidoEl: `2027-02-${String(i + 1).padStart(2, '0')}`,
      }),
    );
    const panel = armarPanelArea(muchos.toReversed(), PARAMETROS, []);
    expect(panel.porResponder).toHaveLength(8);
    expect(panel.porResponder[0]).toMatchObject({ codigo: 'H01', diasEsperando: 37 });
    expect(panel.porResponder[7]?.codigo).toBe('H08');
  });

  it('calcula el cumplimiento a tiempo solo con los completados', () => {
    const panel = armarPanelArea(
      [
        hallazgo('H1', 'completado', { fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-10' }),
        hallazgo('H2', 'completado', { fechaCompromiso: '2027-02-10', cerradoEl: '2027-02-11' }),
        hallazgo('H3', 'completado', { fechaCompromiso: '2027-02-10', cerradoEl: '2027-01-05' }),
        hallazgo('H4', 'en_curso', { fechaCompromiso: '2027-02-01' }),
      ],
      PARAMETROS,
      [],
    );
    expect(panel.cumplimiento).toEqual({ completados: 3, aTiempo: 2, porcentaje: 67 });
  });

  it('reparte lo abierto por estado y por riesgo, y cuenta las reprogramaciones', () => {
    const panel = armarPanelArea(
      [
        hallazgo('H1', 'en_curso', { riesgo: 'alto', cantidadReprogramaciones: 2 }),
        hallazgo('H2', 'en_curso', { riesgo: 'alto', cantidadReprogramaciones: 1 }),
        hallazgo('H3', 'esperando_respuesta', { riesgo: 'bajo' }),
        hallazgo('H4', 'completado', { riesgo: 'alto' }),
      ],
      PARAMETROS,
      [],
    );
    expect(panel.porEstado).toEqual([
      { estado: 'en_curso', cantidad: 2 },
      { estado: 'esperando_respuesta', cantidad: 1 },
    ]);
    expect(panel.porRiesgo).toEqual([
      { riesgo: 'alto', cantidad: 2 },
      { riesgo: 'medio', cantidad: 0 },
      { riesgo: 'bajo', cantidad: 1 },
    ]);
    expect(panel.reprogramaciones).toEqual({ hallazgos: 2, total: 3 });
  });
});
