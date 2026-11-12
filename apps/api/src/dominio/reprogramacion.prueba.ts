import { describe, expect, it } from 'vitest';
import {
  nivelDeReprogramacion,
  puedeDecidirseReprogramacion,
  puedeSolicitarseReprogramacion,
  validarFechaNueva,
} from './reprogramacion.js';

describe('nivelDeReprogramacion (CA-07.1)', () => {
  it('0 previas: el auditor; 1: la Jefatura; 2 o más: la Gerencia', () => {
    expect(nivelDeReprogramacion(0)).toBe('auditor');
    expect(nivelDeReprogramacion(1)).toBe('jefatura');
    expect(nivelDeReprogramacion(2)).toBe('gerencia');
    expect(nivelDeReprogramacion(7)).toBe('gerencia');
  });
});

describe('puedeSolicitarseReprogramacion', () => {
  it('con el hallazgo en curso y sin otra solicitud pendiente', () => {
    expect(
      puedeSolicitarseReprogramacion({ estadoHallazgo: 'en_curso', hayPendiente: false }),
    ).toEqual({ permitido: true });
  });

  it('con una solicitud pendiente responde REPROGRAMACION_PENDIENTE', () => {
    expect(
      puedeSolicitarseReprogramacion({ estadoHallazgo: 'en_curso', hayPendiente: true }),
    ).toEqual({ permitido: false, rechazo: { codigo: 'REPROGRAMACION_PENDIENTE' } });
  });

  it.each([
    'esperando_respuesta',
    'plan_por_aprobar_auditor',
    'evidencia_por_validar_auditor',
    'completado',
  ] as const)('con el hallazgo en %s no hay fecha compromiso que mover', (estadoHallazgo) => {
    expect(puedeSolicitarseReprogramacion({ estadoHallazgo, hayPendiente: false })).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: estadoHallazgo },
    });
  });
});

describe('validarFechaNueva', () => {
  const hoy = '2027-03-10';

  it('debe ser posterior a hoy y a la fecha compromiso', () => {
    expect(
      validarFechaNueva({ fechaNueva: '2027-06-01', fechaCompromiso: '2027-05-01', hoy }),
    ).toEqual({ permitido: true });
  });

  it('una fecha de hoy o anterior no es futura', () => {
    expect(validarFechaNueva({ fechaNueva: hoy, fechaCompromiso: '2027-01-01', hoy })).toEqual({
      permitido: false,
      rechazo: { codigo: 'FECHA_NO_FUTURA' },
    });
  });

  it('una fecha igual o anterior a la compromiso no es una reprogramación', () => {
    for (const fechaNueva of ['2027-05-01', '2027-04-15']) {
      expect(validarFechaNueva({ fechaNueva, fechaCompromiso: '2027-05-01', hoy })).toEqual({
        permitido: false,
        rechazo: { codigo: 'FECHA_NO_POSTERIOR' },
      });
    }
  });

  it('con la compromiso ya vencida basta que sea posterior a hoy', () => {
    expect(
      validarFechaNueva({ fechaNueva: '2027-03-11', fechaCompromiso: '2027-02-01', hoy }).permitido,
    ).toBe(true);
  });
});

describe('puedeDecidirseReprogramacion (CA-07.1)', () => {
  it('nivel auditor: solo el auditor dueño', () => {
    expect(
      puedeDecidirseReprogramacion({ nivel: 'auditor', actorEsDueno: true, rolActor: 'auditor' }),
    ).toEqual({ permitido: true });
    expect(
      puedeDecidirseReprogramacion({ nivel: 'auditor', actorEsDueno: false, rolActor: 'auditor' }),
    ).toEqual({ permitido: false, rechazo: { codigo: 'NO_CORRESPONDE' } });
    // La Jefatura que no es dueña tampoco decide el 1.er nivel.
    expect(
      puedeDecidirseReprogramacion({
        nivel: 'auditor',
        actorEsDueno: false,
        rolActor: 'jefatura_auditoria',
      }).permitido,
    ).toBe(false);
  });

  it('si la Jefatura es la dueña, decide el 1.er nivel (Q-08)', () => {
    expect(
      puedeDecidirseReprogramacion({
        nivel: 'auditor',
        actorEsDueno: true,
        rolActor: 'jefatura_auditoria',
      }).permitido,
    ).toBe(true);
  });

  it('nivel Jefatura y nivel Gerencia: solo ese rol', () => {
    const jefatura = { nivel: 'jefatura', actorEsDueno: true } as const;
    expect(
      puedeDecidirseReprogramacion({ ...jefatura, rolActor: 'jefatura_auditoria' }).permitido,
    ).toBe(true);
    expect(puedeDecidirseReprogramacion({ ...jefatura, rolActor: 'auditor' }).permitido).toBe(
      false,
    );
    expect(puedeDecidirseReprogramacion({ ...jefatura, rolActor: 'gerencia' }).permitido).toBe(
      false,
    );

    const gerencia = { nivel: 'gerencia', actorEsDueno: true } as const;
    expect(puedeDecidirseReprogramacion({ ...gerencia, rolActor: 'gerencia' }).permitido).toBe(
      true,
    );
    expect(
      puedeDecidirseReprogramacion({ ...gerencia, rolActor: 'jefatura_auditoria' }).permitido,
    ).toBe(false);
    expect(puedeDecidirseReprogramacion({ ...gerencia, rolActor: 'auditor' }).permitido).toBe(
      false,
    );
  });
});
