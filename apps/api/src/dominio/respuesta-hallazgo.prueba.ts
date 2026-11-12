import { describe, expect, it } from 'vitest';
import {
  excedePlazoMaximo,
  fechaLimiteDelPlazo,
  nivelDeRevision,
  plazoMaximoEnDias,
  puedeDecidirDiscrepancia,
  puedeResponderse,
  puedeRevisarPlan,
  resultadoDeAprobarPlan,
  validarFechaPropuesta,
} from './respuesta-hallazgo.js';

describe('puedeResponderse', () => {
  it('el área responde cuando el hallazgo la espera o le devolvieron el plan', () => {
    expect(puedeResponderse('esperando_respuesta').permitido).toBe(true);
    expect(puedeResponderse('plan_devuelto').permitido).toBe(true);
  });

  it.each([
    'plan_por_aprobar_auditor',
    'plan_por_aprobar_jefatura',
    'discrepancia',
    'riesgo_por_aprobar_gerencia',
    'en_curso',
    'completado',
  ] as const)('en %s no se vuelve a responder', (estadoActual) => {
    expect(puedeResponderse(estadoActual)).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual },
    });
  });
});

describe('fecha propuesta', () => {
  it('debe ser posterior a hoy', () => {
    expect(validarFechaPropuesta('2027-03-11', '2027-03-10').permitido).toBe(true);
    expect(validarFechaPropuesta('2027-03-10', '2027-03-10')).toEqual({
      permitido: false,
      rechazo: { codigo: 'FECHA_NO_FUTURA' },
    });
    expect(validarFechaPropuesta('2027-03-01', '2027-03-10').permitido).toBe(false);
  });
});

describe('plazo máximo (RF-42)', () => {
  const plazos = { alto: 90, medio: 180, bajo: 365 };

  it('toma los días del riesgo del hallazgo', () => {
    expect(plazoMaximoEnDias('alto', plazos)).toBe(90);
    expect(plazoMaximoEnDias('medio', plazos)).toBe(180);
    expect(plazoMaximoEnDias('bajo', plazos)).toBe(365);
  });

  it('el límite es la fecha de la respuesta más el plazo', () => {
    expect(fechaLimiteDelPlazo('2027-03-10', 90)).toBe('2027-06-08');
    expect(fechaLimiteDelPlazo('2027-12-31', 1)).toBe('2028-01-01');
  });

  it('la fecha del último día todavía cabe; un día después ya excede', () => {
    expect(excedePlazoMaximo('2027-06-08', '2027-03-10', 90)).toBe(false);
    expect(excedePlazoMaximo('2027-06-09', '2027-03-10', 90)).toBe(true);
    expect(excedePlazoMaximo('2027-04-01', '2027-03-10', 90)).toBe(false);
  });
});

describe('nivel de revisión del plan (SoD-3)', () => {
  it('el estado indica quién revisa', () => {
    expect(nivelDeRevision('plan_por_aprobar_auditor')).toBe('auditor');
    expect(nivelDeRevision('plan_por_aprobar_jefatura')).toBe('jefatura');
    expect(nivelDeRevision('en_curso')).toBeNull();
  });

  it('el 1.er nivel es solo del auditor dueño', () => {
    const base = { estadoHallazgo: 'plan_por_aprobar_auditor', actorEsJefatura: false } as const;
    expect(puedeRevisarPlan({ ...base, actorEsDueno: true })).toEqual({
      permitido: true,
      nivel: 'auditor',
    });
    expect(puedeRevisarPlan({ ...base, actorEsDueno: false })).toEqual({
      permitido: false,
      rechazo: { codigo: 'NO_CORRESPONDE' },
    });
    // Ni la Jefatura puede revisar el plan de un hallazgo ajeno en el 1.er nivel.
    expect(
      puedeRevisarPlan({ ...base, actorEsDueno: false, actorEsJefatura: true }).permitido,
    ).toBe(false);
  });

  it('el 2.º nivel es de la Jefatura', () => {
    const base = { estadoHallazgo: 'plan_por_aprobar_jefatura', actorEsDueno: true } as const;
    expect(puedeRevisarPlan({ ...base, actorEsJefatura: true }).permitido).toBe(true);
    expect(puedeRevisarPlan({ ...base, actorEsJefatura: false }).permitido).toBe(false);
  });

  it('fuera de revisión no hay nada que aprobar', () => {
    expect(
      puedeRevisarPlan({ estadoHallazgo: 'en_curso', actorEsDueno: true, actorEsJefatura: true }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'en_curso' },
    });
  });
});

describe('resultadoDeAprobarPlan', () => {
  it('un plan dentro del plazo queda aprobado', () => {
    expect(
      resultadoDeAprobarPlan({ nivel: 'auditor', excedePlazo: false, duenoEsJefatura: false }),
    ).toBe('aprobado');
  });

  it('un plan que excede el plazo pasa a la Jefatura', () => {
    expect(
      resultadoDeAprobarPlan({ nivel: 'auditor', excedePlazo: true, duenoEsJefatura: false }),
    ).toBe('pendiente_jefatura');
  });

  it('si el dueño es la Jefatura no hay un revisor superior (SoD-5)', () => {
    expect(
      resultadoDeAprobarPlan({ nivel: 'auditor', excedePlazo: true, duenoEsJefatura: true }),
    ).toBe('aprobado');
  });

  it('el 2.º nivel siempre aprueba', () => {
    expect(
      resultadoDeAprobarPlan({ nivel: 'jefatura', excedePlazo: true, duenoEsJefatura: false }),
    ).toBe('aprobado');
  });
});

describe('puedeDecidirDiscrepancia', () => {
  it('solo el auditor dueño y solo ante una discrepancia', () => {
    expect(
      puedeDecidirDiscrepancia({ estadoHallazgo: 'discrepancia', actorEsDueno: true }).permitido,
    ).toBe(true);
    expect(
      puedeDecidirDiscrepancia({ estadoHallazgo: 'discrepancia', actorEsDueno: false }),
    ).toEqual({ permitido: false, rechazo: { codigo: 'NO_CORRESPONDE' } });
    expect(
      puedeDecidirDiscrepancia({ estadoHallazgo: 'en_curso', actorEsDueno: true }).permitido,
    ).toBe(false);
  });
});
