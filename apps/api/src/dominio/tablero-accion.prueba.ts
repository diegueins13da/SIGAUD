import { describe, expect, it } from 'vitest';
import {
  avancePorInforme,
  coberturaPorNivel,
  hallazgosCriticos,
  vencimientosProximos,
  type HallazgoParaAccion,
} from './tablero-accion.js';

const HOY = '2027-03-10';
let n = 0;
const hallazgo = (extra: Partial<HallazgoParaAccion>): HallazgoParaAccion => {
  n += 1;
  return {
    id: `h${String(n)}`,
    codigo: `INF-${String(n).padStart(2, '0')}`,
    titulo: 'Título',
    riesgo: 'medio',
    area: 'Tesorería',
    estado: 'en_curso',
    fechaCompromiso: '2027-09-01',
    informe: { id: 'i1', codigo: 'INF2027-1', asunto: 'Cartera' },
    ...extra,
  };
};

describe('hallazgosCriticos', () => {
  it('pone primero lo vencido (riesgo más alto y más atrasado) y luego lo de riesgo alto que aún no vence', () => {
    const { filas, total } = hallazgosCriticos(
      [
        hallazgo({ codigo: 'A', riesgo: 'bajo', fechaCompromiso: '2027-01-01' }), // vencido 68 d
        hallazgo({ codigo: 'B', riesgo: 'alto', fechaCompromiso: '2027-03-01' }), // vencido 9 d
        hallazgo({ codigo: 'C', riesgo: 'alto', fechaCompromiso: '2027-02-01' }), // vencido 37 d
        hallazgo({ codigo: 'D', riesgo: 'alto', fechaCompromiso: '2027-03-20' }), // por vencer
        hallazgo({
          codigo: 'E',
          riesgo: 'alto',
          estado: 'esperando_respuesta',
          fechaCompromiso: null,
        }),
        hallazgo({ codigo: 'F', riesgo: 'medio', fechaCompromiso: '2027-03-20' }), // por vencer, no crítico
        hallazgo({
          codigo: 'G',
          riesgo: 'alto',
          estado: 'completado',
          fechaCompromiso: '2027-01-01',
        }),
      ],
      HOY,
      15,
      10,
    );
    expect(filas.map((fila) => [fila.codigo, fila.motivo])).toEqual([
      ['C', 'vencido'],
      ['B', 'vencido'],
      ['A', 'vencido'],
      ['D', 'riesgo_alto_por_vencer'],
      ['E', 'riesgo_alto_sin_plan'],
    ]);
    expect(total).toBe(5);
  });

  it('recorta al máximo pero dice cuántos hay en total', () => {
    const muchos = Array.from({ length: 5 }, (_, i) =>
      hallazgo({ codigo: `V${String(i)}`, fechaCompromiso: '2027-01-01' }),
    );
    const { filas, total } = hallazgosCriticos(muchos, HOY, 15, 2);
    expect(filas).toHaveLength(2);
    expect(total).toBe(5);
  });
});

describe('vencimientosProximos', () => {
  it('lista lo que vence dentro de la ventana, lo más cercano primero, sin lo vencido ni lo cerrado', () => {
    const { filas, total } = vencimientosProximos(
      [
        hallazgo({ codigo: 'A', fechaCompromiso: '2027-03-25' }),
        hallazgo({ codigo: 'B', fechaCompromiso: '2027-03-12' }),
        hallazgo({ codigo: 'C', fechaCompromiso: '2027-06-01' }),
        hallazgo({ codigo: 'D', fechaCompromiso: '2027-03-01' }),
        hallazgo({ codigo: 'E', estado: 'completado', fechaCompromiso: '2027-03-11' }),
      ],
      HOY,
      30,
      10,
    );
    expect(filas.map((fila) => [fila.codigo, fila.diasRestantes])).toEqual([
      ['B', 2],
      ['A', 15],
    ]);
    expect(total).toBe(2);
  });
});

describe('avancePorInforme', () => {
  it('cuenta cerrados, vencidos y en curso por informe y deja primero los más rezagados', () => {
    const otro = { id: 'i2', codigo: 'INT2027-1', asunto: 'Tesorería' };
    const avance = avancePorInforme(
      [
        hallazgo({ estado: 'completado' }),
        hallazgo({ fechaCompromiso: '2027-01-01' }),
        hallazgo({}),
        hallazgo({ informe: otro }),
        hallazgo({ informe: otro, estado: 'completado' }),
        hallazgo({
          informe: { id: 'i3', codigo: 'INF-TODO', asunto: 'Listo' },
          estado: 'completado',
        }),
      ],
      HOY,
      15,
      10,
    );
    expect(
      avance.map((fila) => [fila.codigo, fila.total, fila.cerrados, fila.vencidos, fila.enCurso]),
    ).toEqual([
      ['INF2027-1', 3, 1, 1, 1],
      ['INT2027-1', 2, 1, 0, 1],
    ]);
  });
});

describe('coberturaPorNivel', () => {
  it('distingue lo ejecutado, lo programado y lo que no tiene ningún trabajo', () => {
    const cobertura = coberturaPorNivel(
      [
        { codigo: 'U1', nivel: 'Crítico' },
        { codigo: 'U2', nivel: 'Crítico' },
        { codigo: 'U3', nivel: 'Alto' },
        { codigo: 'U4', nivel: 'Alto' },
      ],
      [
        { codigoUnidad: 'U1', estado: 'ejecutada' },
        { codigoUnidad: 'U2', estado: 'planificada' },
        { codigoUnidad: 'U3', estado: 'en_ejecucion' },
        { codigoUnidad: null, estado: 'planificada' },
      ],
      ['Crítico', 'Alto', 'Medio'],
    );
    expect(cobertura).toEqual([
      { nombre: 'Crítico', unidades: 2, ejecutadas: 1, programadas: 1, sinTrabajo: 0 },
      { nombre: 'Alto', unidades: 2, ejecutadas: 0, programadas: 1, sinTrabajo: 1 },
    ]);
  });
});
