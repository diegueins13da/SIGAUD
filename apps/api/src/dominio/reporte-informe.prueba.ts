import { describe, expect, it } from 'vitest';
import { analizarInforme, type HallazgoDelReporte } from './reporte-informe.js';

const PARAMETROS = {
  hoy: '2027-03-10',
  diasPorVencer: 15,
  meta: { meta: 80, operador: '>=' as const },
};

const hallazgo = (extra: Partial<HallazgoDelReporte>): HallazgoDelReporte => ({
  id: extra.codigo ?? 'h',
  codigo: 'INF2027-1-01',
  titulo: 'Título',
  riesgo: 'medio',
  area: 'Tesorería',
  estado: 'en_curso',
  fechaCompromiso: '2027-06-01',
  cerradoEl: null,
  avance: 40,
  reprogramaciones: 0,
  enEstadoDesde: null,
  ...extra,
});

describe('analizarInforme', () => {
  it('un informe sin hallazgos lo dice y no inventa conclusiones', () => {
    const analisis = analizarInforme([], PARAMETROS);
    expect(analisis.resumen).toEqual(['El informe no tiene hallazgos registrados.']);
    expect(analisis.conclusiones).toEqual([]);
    expect(analisis.recomendaciones).toEqual([]);
  });

  it('sin desviaciones ninguna regla se activa y lo dice', () => {
    const analisis = analizarInforme(
      [
        hallazgo({ codigo: 'A-01' }),
        hallazgo({
          codigo: 'A-02',
          estado: 'completado',
          cerradoEl: '2027-02-01',
          fechaCompromiso: '2027-02-10',
        }),
      ],
      PARAMETROS,
    );
    expect(analisis.indicadores).toMatchObject({ total: 2, abiertos: 1, cerrados: 1, vencidos: 0 });
    expect(analisis.resumen[0]).toBe('El informe dejó 2 hallazgos: 1 cerrado (50 %) y 1 abierto.');
    expect(analisis.resumen[1]).toBe('Ningún hallazgo abierto ha pasado su fecha compromiso.');
    expect(analisis.conclusiones).toEqual([
      'No se detectaron desviaciones: ninguna de las reglas del análisis se activó.',
    ]);
    expect(analisis.recomendaciones).toEqual([]);
  });

  it('cada conclusión cita la cifra o los códigos que la sustentan', () => {
    const analisis = analizarInforme(
      [
        hallazgo({
          codigo: 'A-01',
          riesgo: 'alto',
          area: 'Crédito',
          fechaCompromiso: '2027-01-05',
        }),
        hallazgo({
          codigo: 'A-02',
          riesgo: 'medio',
          area: 'Crédito',
          fechaCompromiso: '2027-02-20',
        }),
        hallazgo({ codigo: 'A-03', area: 'Tesorería', reprogramaciones: 2 }),
        hallazgo({ codigo: 'A-04', estado: 'esperando_respuesta', fechaCompromiso: null }),
        hallazgo({
          codigo: 'A-05',
          estado: 'plan_por_aprobar_auditor',
          enEstadoDesde: '2027-01-01',
        }),
      ],
      PARAMETROS,
    );
    expect(analisis.indicadores).toMatchObject({
      vencidos: 2,
      sinPlan: 1,
      reprogramadosDosOMas: 1,
      decisionesEstancadas: 1,
    });
    expect(analisis.resumen[1]).toBe(
      '2 hallazgos están vencidos; el más atrasado (A-01) lleva 64 días.',
    );
    expect(analisis.conclusiones).toEqual(
      expect.arrayContaining([
        '1 hallazgo de riesgo alto sigue abierto (A-01).',
        'Crédito concentra 2 de los 2 hallazgos vencidos.',
        '1 hallazgo lleva 15 días o más esperando una decisión interna (A-05); mientras nadie decide, no corre ningún plazo.',
        '1 hallazgo fue reprogramado dos o más veces (A-03): su plazo original ya no se sostiene.',
        '1 hallazgo aún no tiene un plan de acción aprobado (A-04).',
      ]),
    );
    expect(analisis.recomendaciones).toEqual(
      expect.arrayContaining([
        'Acordar con Crédito la regularización de 2 hallazgos vencidos, empezando por los de riesgo alto.',
        'Resolver las decisiones pendientes de A-05: la espera más larga es de 68 días.',
        'Pedir el plan de acción de A-04 a las áreas responsables.',
      ]),
    );
  });

  it('con un solo hallazgo vencido la recomendación va en singular', () => {
    const analisis = analizarInforme(
      [hallazgo({ codigo: 'A', area: 'Crédito', fechaCompromiso: '2027-01-05' })],
      PARAMETROS,
    );
    expect(analisis.recomendaciones).toContain(
      'Acordar con Crédito la regularización de 1 hallazgo vencido.',
    );
  });

  it('lo vencido va primero, el más atrasado arriba, y lo cerrado al final', () => {
    const analisis = analizarInforme(
      [
        hallazgo({
          codigo: 'C',
          estado: 'completado',
          cerradoEl: '2027-01-01',
          fechaCompromiso: '2027-01-10',
        }),
        hallazgo({ codigo: 'B', fechaCompromiso: '2027-02-28' }),
        hallazgo({ codigo: 'A', fechaCompromiso: '2027-01-02' }),
        hallazgo({ codigo: 'D', fechaCompromiso: '2027-06-01' }),
      ],
      PARAMETROS,
    );
    expect(analisis.hallazgos.map((fila) => fila.codigo)).toEqual(['A', 'B', 'D', 'C']);
    expect(analisis.hallazgos[0]).toMatchObject({ alerta: 'vencido', diasVencido: 67 });
  });

  it('el semáforo del cumplimiento sale de la meta de la cooperativa y nunca de un valor fijo', () => {
    const incumple = analizarInforme(
      [
        hallazgo({ codigo: 'A', fechaCompromiso: '2027-01-05' }),
        hallazgo({
          codigo: 'B',
          estado: 'completado',
          cerradoEl: '2027-02-01',
          fechaCompromiso: '2027-02-10',
        }),
      ],
      PARAMETROS,
    );
    expect(incumple.indicadores.cumplimientoDeFechas).toMatchObject({
      valor: 50,
      exigibles: 2,
      cumplen: 1,
      meta: 80,
      semaforo: 'rojo',
    });
    expect(incumple.conclusiones).toContain(
      'El cumplimiento de fechas (50 %) está por debajo de la meta de la cooperativa.',
    );
    const sinMeta = analizarInforme([hallazgo({ codigo: 'A', fechaCompromiso: '2027-01-05' })], {
      ...PARAMETROS,
      meta: null,
    });
    expect(sinMeta.indicadores.cumplimientoDeFechas.semaforo).toBe('sin_meta');
  });

  it('agrupa por área y por riesgo', () => {
    const analisis = analizarInforme(
      [
        hallazgo({ codigo: 'A', area: 'Crédito', riesgo: 'alto' }),
        hallazgo({ codigo: 'B', area: 'Crédito', riesgo: 'bajo', fechaCompromiso: '2027-01-02' }),
        hallazgo({ codigo: 'C', area: 'Tesorería', riesgo: 'alto' }),
      ],
      PARAMETROS,
    );
    expect(analisis.porArea).toEqual([
      { nombre: 'Crédito', total: 2, abiertos: 2, vencidos: 1 },
      { nombre: 'Tesorería', total: 1, abiertos: 1, vencidos: 0 },
    ]);
    expect(analisis.porRiesgo).toEqual([
      { riesgo: 'alto', total: 2, abiertos: 2 },
      { riesgo: 'medio', total: 0, abiertos: 0 },
      { riesgo: 'bajo', total: 1, abiertos: 1 },
    ]);
  });
});
