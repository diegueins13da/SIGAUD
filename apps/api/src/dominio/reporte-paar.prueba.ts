import { describe, expect, it } from 'vitest';
import { analizarPaar, type ActividadParaReporte, type ParametrosPaar } from './reporte-paar.js';

const PARAMETROS: ParametrosPaar = {
  hoy: '2027-05-10',
  mes: 5,
  diasDeEspera: 15,
  meta: { meta: 80, operador: '>=' },
  obligatoriasSinTrabajo: [],
};

const actividad = (extra: Partial<ActividadParaReporte>): ActividadParaReporte => ({
  codigo: 'A1',
  nombre: 'Trabajo',
  estado: 'planificada',
  tipo: 'auditoria',
  meses: [3],
  noPlanificada: false,
  ...extra,
});

describe('analizarPaar', () => {
  it('un plan sin trabajos lo dice y no inventa conclusiones', () => {
    const analisis = analizarPaar([], [], PARAMETROS);
    expect(analisis.resumen).toEqual(['El plan no tiene trabajos vigentes.']);
    expect(analisis.conclusiones).toEqual([]);
    expect(analisis.avance.porcentaje).toBeNull();
  });

  it('mide el avance solo contra lo que ya debía estar terminado a la fecha', () => {
    const analisis = analizarPaar(
      [
        actividad({ codigo: 'A', estado: 'ejecutada', meses: [2] }),
        actividad({ codigo: 'B', estado: 'planificada', meses: [4] }),
        actividad({ codigo: 'C', estado: 'planificada', meses: [9] }),
      ],
      [],
      PARAMETROS,
    );
    expect(analisis.avance).toMatchObject({
      planificadas: 2,
      ejecutadas: 1,
      porcentaje: 50,
      meta: 80,
      semaforo: 'rojo',
    });
    expect(analisis.atrasadas.map((trabajo) => [trabajo.codigo, trabajo.mesesDeAtraso])).toEqual([
      ['B', 1],
    ]);
    expect(analisis.conclusiones).toContain(
      'El avance a la fecha (50 %) está por debajo de la meta de la cooperativa.',
    );
    expect(analisis.recomendaciones[0]).toContain('B');
  });

  it('separa los trabajos del mes de los que empiezan en los próximos dos meses', () => {
    const analisis = analizarPaar(
      [
        actividad({ codigo: 'M', meses: [5, 6] }),
        actividad({ codigo: 'P1', meses: [7] }),
        actividad({ codigo: 'P2', meses: [6, 7] }),
        actividad({ codigo: 'LEJOS', meses: [9] }),
        actividad({ codigo: 'HECHO', estado: 'ejecutada', meses: [5] }),
      ],
      [],
      PARAMETROS,
    );
    expect(analisis.delMes.map((trabajo) => trabajo.codigo)).toEqual(['M']);
    expect(analisis.proximas.map((trabajo) => trabajo.codigo)).toEqual(['P2', 'P1']);
  });

  it('las solicitudes que llevan días sin resolverse se señalan con su antigüedad', () => {
    const analisis = analizarPaar(
      [actividad({ meses: [8] })],
      [
        {
          tipo: 'agregar',
          codigoActividad: null,
          motivo: 'Pedido de la Gerencia',
          solicitadaEl: '2027-04-10',
        },
        {
          tipo: 'cancelar',
          codigoActividad: 'A1',
          motivo: 'Ya no aplica',
          solicitadaEl: '2027-05-08',
        },
      ],
      PARAMETROS,
    );
    expect(analisis.solicitudes.map((solicitud) => solicitud.diasEsperando)).toEqual([30, 2]);
    expect(analisis.conclusiones).toContain(
      '1 solicitud de cambio lleva 15 días o más sin resolverse; la más antigua, 30 días.',
    );
  });

  it('una unidad obligatoria sin trabajo y sin justificación se señala; con justificación no', () => {
    const analisis = analizarPaar([actividad({ meses: [8] })], [], {
      ...PARAMETROS,
      obligatoriasSinTrabajo: [
        { codigo: 'U1', nombre: 'Crédito', nivel: 'Crítico', justificada: false },
        { codigo: 'U2', nombre: 'Tesorería', nivel: 'Alto', justificada: true },
      ],
    });
    expect(analisis.conclusiones).toContain(
      '1 unidad de programación obligatoria no tiene ningún trabajo ni justificación (U1).',
    );
  });

  it('sin meta no hay semáforo ni conclusión sobre la meta', () => {
    const analisis = analizarPaar([actividad({ codigo: 'B', meses: [4] })], [], {
      ...PARAMETROS,
      meta: null,
    });
    expect(analisis.avance.semaforo).toBe('sin_meta');
    expect(analisis.conclusiones.join(' ')).not.toContain('meta de la cooperativa');
  });
});
