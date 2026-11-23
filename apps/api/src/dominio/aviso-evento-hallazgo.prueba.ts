import { describe, expect, it } from 'vitest';
import { avisoPorEventoDeHallazgo } from './aviso-evento-hallazgo.js';

const contexto = {
  codigo: 'INF2027-1-01',
  titulo: 'Conciliaciones sin revisar',
  fechaCompromiso: '2027-05-01',
  nombreActor: 'Andrés Molina',
};

describe('avisoPorEventoDeHallazgo', () => {
  it.each([
    ['plan_aprobado', 'area'],
    ['plan_devuelto', 'area'],
    ['discrepancia_mantenida', 'area'],
    ['descargo_aceptado', 'area'],
    ['evidencias_devueltas', 'area'],
    ['riesgo_asumido_aprobado', 'area_y_dueno'],
    ['riesgo_asumido_rechazado', 'area_y_dueno'],
    ['reprogramacion_aprobada', 'area_y_dueno'],
    ['reprogramacion_rechazada', 'area_y_dueno'],
    ['reabierto', 'area_y_dueno'],
    ['hallazgo_cerrado', 'area_y_dueno'],
  ] as const)('%s avisa a %s con el código y quién lo hizo', (tipo, destino) => {
    const aviso = avisoPorEventoDeHallazgo(tipo, contexto);
    expect(aviso?.destino).toBe(destino);
    expect(aviso?.asunto).toContain(contexto.codigo);
    expect(aviso?.mensaje).toContain(contexto.nombreActor);
    expect(aviso?.mensaje).toContain(contexto.titulo);
  });

  it('incluye la fecha compromiso cuando importa y la omite si no hay', () => {
    expect(avisoPorEventoDeHallazgo('plan_aprobado', contexto)?.mensaje).toContain('2027-05-01');
    expect(
      avisoPorEventoDeHallazgo('plan_aprobado', { ...contexto, fechaCompromiso: null })?.mensaje,
    ).not.toContain('Fecha compromiso');
  });

  it('los eventos que no cambian lo que alguien debe hacer no avisan', () => {
    for (const tipo of ['creado', 'editado', 'avance_actualizado', 'evidencia_subida', 'x']) {
      expect(avisoPorEventoDeHallazgo(tipo, contexto), tipo).toBeNull();
    }
  });
});
