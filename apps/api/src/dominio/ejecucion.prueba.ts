import { describe, expect, it } from 'vitest';
import {
  estadoTrasIniciar,
  puedeAprobarsePrograma,
  puedeCerrarse,
  puedeDevolverseProgramaPor,
  puedeIniciarse,
  puedeReabrirse,
  puedeRevertirseInicio,
} from './ejecucion.js';

const iniciable = {
  estadoPlan: 'aprobado',
  estadoActividad: 'planificada',
  independencia: true,
  cambioPendiente: false,
} as const;

describe('puedeIniciarse', () => {
  it('una actividad planificada o reprogramada de un plan aprobado o enviado', () => {
    expect(puedeIniciarse(iniciable)).toEqual({ permitido: true });
    expect(puedeIniciarse({ ...iniciable, estadoActividad: 'reprogramada' })).toEqual({
      permitido: true,
    });
    expect(puedeIniciarse({ ...iniciable, estadoPlan: 'enviado' })).toEqual({ permitido: true });
  });

  it('en un plan en borrador no se ejecuta nada', () => {
    expect(puedeIniciarse({ ...iniciable, estadoPlan: 'borrador' })).toEqual({
      permitido: false,
      rechazo: { codigo: 'PLAN_NO_APROBADO', estadoPlan: 'borrador' },
    });
  });

  it.each(['inicio_por_aprobar', 'en_ejecucion', 'ejecutada', 'cancelada'] as const)(
    'no se inicia una actividad %s',
    (estadoActividad) => {
      expect(puedeIniciarse({ ...iniciable, estadoActividad })).toEqual({
        permitido: false,
        rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: estadoActividad },
      });
    },
  );

  it('con un posible conflicto de independencia no se puede iniciar', () => {
    expect(puedeIniciarse({ ...iniciable, independencia: false })).toEqual({
      permitido: false,
      rechazo: { codigo: 'INDEPENDENCIA_NO_DECLARADA' },
    });
  });

  it('con un cambio por aprobar tampoco', () => {
    expect(puedeIniciarse({ ...iniciable, cambioPendiente: true })).toEqual({
      permitido: false,
      rechazo: { codigo: 'CAMBIO_PENDIENTE' },
    });
  });
});

describe('quién necesita aprobación', () => {
  it('la Jefatura inicia directamente; el Auditor espera su aprobación', () => {
    expect(estadoTrasIniciar({ apruebaProgramas: true })).toBe('en_ejecucion');
    expect(estadoTrasIniciar({ apruebaProgramas: false })).toBe('inicio_por_aprobar');
  });
});

describe('aprobar o devolver el programa', () => {
  it('solo cuando está por aprobar y lo aprueba otra persona', () => {
    expect(puedeAprobarsePrograma('aprobado', 'inicio_por_aprobar', 'auditor-1', 'jefa')).toEqual({
      permitido: true,
    });
    expect(puedeAprobarsePrograma('aprobado', 'en_ejecucion', 'auditor-1', 'jefa')).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'en_ejecucion' },
    });
  });

  it('nadie aprueba su propio programa (segregación de funciones)', () => {
    expect(puedeAprobarsePrograma('aprobado', 'inicio_por_aprobar', 'jefa', 'jefa')).toEqual({
      permitido: false,
      rechazo: { codigo: 'VIOLACION_SEGREGACION' },
    });
  });

  it('devolver solo aplica a un programa por aprobar', () => {
    expect(puedeDevolverseProgramaPor('aprobado', 'inicio_por_aprobar')).toEqual({
      permitido: true,
    });
    expect(puedeDevolverseProgramaPor('aprobado', 'planificada').permitido).toBe(false);
  });
});

describe('cerrar, revertir y reabrir', () => {
  it('cerrar: solo lo que está en ejecución', () => {
    expect(puedeCerrarse('aprobado', 'en_ejecucion')).toEqual({ permitido: true });
    for (const estado of ['planificada', 'inicio_por_aprobar', 'ejecutada', 'cancelada'] as const) {
      expect(puedeCerrarse('aprobado', estado).permitido, estado).toBe(false);
    }
  });

  it('revertir el inicio: lo que está por aprobar o en ejecución', () => {
    expect(puedeRevertirseInicio('aprobado', 'inicio_por_aprobar')).toEqual({ permitido: true });
    expect(puedeRevertirseInicio('aprobado', 'en_ejecucion')).toEqual({ permitido: true });
    expect(puedeRevertirseInicio('aprobado', 'ejecutada').permitido).toBe(false);
    expect(puedeRevertirseInicio('aprobado', 'planificada').permitido).toBe(false);
  });

  it('reabrir: solo lo ejecutado', () => {
    expect(puedeReabrirse('aprobado', 'ejecutada')).toEqual({ permitido: true });
    expect(puedeReabrirse('aprobado', 'en_ejecucion').permitido).toBe(false);
  });

  it('nada de esto funciona con el plan en borrador', () => {
    expect(puedeCerrarse('borrador', 'en_ejecucion').permitido).toBe(false);
    expect(puedeReabrirse('borrador', 'ejecutada').permitido).toBe(false);
    expect(puedeRevertirseInicio('borrador', 'en_ejecucion').permitido).toBe(false);
  });
});
