import { describe, expect, it } from 'vitest';
import {
  analizarVencidos,
  type HallazgoDeVencidos,
  type ParametrosDeVencidos,
} from './reporte-vencidos.js';

const PARAMETROS: ParametrosDeVencidos = {
  hoy: '2027-06-30',
  diasPorVencer: 15,
  escalamiento: { dias: 30, destinatarios: ['Gerencia', 'Jefatura de Auditoría'] },
  organo: 'Consejo de Vigilancia',
};

const hallazgo = (extra: Partial<HallazgoDeVencidos>): HallazgoDeVencidos => ({
  id: extra.codigo ?? 'h',
  codigo: 'INF2027-1-01',
  informe: 'INF2027-1',
  titulo: 'Título',
  riesgo: 'medio',
  area: 'Tesorería',
  estado: 'en_curso',
  fechaCompromiso: '2027-09-01',
  cerradoEl: null,
  avance: 10,
  reprogramaciones: 0,
  enEstadoDesde: null,
  ...extra,
});

describe('analizarVencidos', () => {
  it('sin vencidos lo dice y no inventa conclusiones ni recomendaciones', () => {
    const analisis = analizarVencidos([hallazgo({ codigo: 'A' })], [], PARAMETROS);
    expect(analisis.resumen).toEqual(['No hay hallazgos vencidos.']);
    expect(analisis.conclusiones).toEqual([
      'No se detectaron desviaciones: ninguna de las reglas del análisis se activó.',
    ]);
    expect(analisis.recomendaciones).toEqual([]);
    expect(analisis.vencidos).toEqual([]);
  });

  it('asigna el nivel y el responsable según los días de atraso y la regla de escalamiento', () => {
    const analisis = analizarVencidos(
      [
        hallazgo({ codigo: 'A', fechaCompromiso: '2027-06-20' }), // 10 días: el área
        hallazgo({ codigo: 'B', fechaCompromiso: '2027-05-01' }), // 60 días: escalar
        hallazgo({ codigo: 'C', fechaCompromiso: '2027-02-01' }), // 149 días: órgano
      ],
      [],
      PARAMETROS,
    );
    expect(analisis.vencidos.map((fila) => [fila.codigo, fila.nivel, fila.responsable])).toEqual([
      ['C', 'organo', 'Consejo de Vigilancia'],
      ['B', 'escalar', 'Gerencia y Jefatura de Auditoría'],
      ['A', 'area', 'Tesorería'],
    ]);
    expect(analisis.vencidos[1]?.accion).toBe(
      'Escalar el caso a Gerencia y Jefatura de Auditoría.',
    );
    expect(analisis.indicadores).toMatchObject({ vencidos: 3, enEscalamiento: 2, alOrgano: 1 });
    expect(analisis.tramos).toEqual([
      { tramo: '1_30', cantidad: 1 },
      { tramo: '31_60', cantidad: 1 },
      { tramo: '61_90', cantidad: 0 },
      { tramo: 'mas_90', cantidad: 1 },
    ]);
  });

  it('el umbral de escalamiento sale de la regla de la cooperativa y no del código', () => {
    const analisis = analizarVencidos(
      [hallazgo({ codigo: 'A', fechaCompromiso: '2027-06-20' })],
      [],
      { ...PARAMETROS, escalamiento: { dias: 5, destinatarios: ['Gerencia'] } },
    );
    expect(analisis.vencidos[0]).toMatchObject({ nivel: 'escalar', responsable: 'Gerencia' });
    expect(analisis.umbrales.escalamientoDias).toBe(5);
  });

  it('cada conclusión cita los códigos y cada recomendación sale de su regla', () => {
    const analisis = analizarVencidos(
      [
        hallazgo({
          codigo: 'A',
          riesgo: 'alto',
          fechaCompromiso: '2027-01-10',
          reprogramaciones: 3,
        }),
        hallazgo({ codigo: 'B', fechaCompromiso: '2027-05-01' }),
        hallazgo({ codigo: 'C', fechaCompromiso: '2027-06-01' }),
        hallazgo({
          codigo: 'D',
          area: 'Crédito',
          estado: 'plan_por_aprobar_auditor',
          enEstadoDesde: '2027-05-01',
        }),
      ],
      [{ hallazgo: 'A', informe: 'INF2027-1', area: 'Tesorería', venceEl: '2027-06-01' }],
      PARAMETROS,
    );
    expect(analisis.conclusiones).toEqual(
      expect.arrayContaining([
        '1 hallazgo de riesgo alto está vencido (A).',
        '1 hallazgo lleva 90 días o más vencidos (A): corresponde informar al Consejo de Vigilancia.',
        '1 hallazgo supera los 30 días de atraso de la regla de escalamiento (B).',
        'Tesorería concentra 3 de los 3 hallazgos vencidos.',
        '1 hallazgo vencido ya fue reprogramado 3 veces o más (A).',
        '1 verificación posterior sigue sin resultado después de su fecha (A).',
        '1 hallazgo lleva 15 días o más esperando una decisión interna (D); mientras nadie decide, no corre ningún plazo.',
      ]),
    );
    expect(analisis.recomendaciones).toEqual(
      expect.arrayContaining([
        'Escalar el caso B a Gerencia y Jefatura de Auditoría.',
        'Incluir el caso A en lo que se informa al Consejo de Vigilancia.',
        'Programar la visita de verificación de los casos con la fecha vencida.',
      ]),
    );
    expect(analisis.indicadores).toMatchObject({
      riesgoAlto: 1,
      reprogramadosTercerNivel: 1,
      verificacionesVencidas: 1,
      decisionesEstancadas: 1,
    });
  });

  it('una verificación que todavía no vence no cuenta, y la que vence se ordena por atraso', () => {
    const analisis = analizarVencidos(
      [],
      [
        { hallazgo: 'A', informe: 'I', area: 'X', venceEl: '2027-07-10' },
        { hallazgo: 'B', informe: 'I', area: 'X', venceEl: '2027-06-20' },
        { hallazgo: 'C', informe: 'I', area: 'X', venceEl: '2027-05-01' },
      ],
      PARAMETROS,
    );
    expect(analisis.verificaciones.map((fila) => [fila.hallazgo, fila.diasVencida])).toEqual([
      ['C', 60],
      ['B', 10],
    ]);
  });

  it('un área sin al menos 3 vencidos no se señala como concentración', () => {
    const analisis = analizarVencidos(
      [
        hallazgo({ codigo: 'A', fechaCompromiso: '2027-06-20' }),
        hallazgo({ codigo: 'B', fechaCompromiso: '2027-06-21' }),
      ],
      [],
      PARAMETROS,
    );
    expect(analisis.conclusiones.join(' ')).not.toContain('concentra');
  });
});
