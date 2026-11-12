import { describe, expect, it } from 'vitest';
import {
  puedeReabrirse,
  puedeRevisarEvidencias,
  requiereVerificacionPosterior,
  resultadoDeValidar,
} from './cierre-hallazgo.js';

describe('puedeRevisarEvidencias', () => {
  const base = { actorEsDueno: false, actorEsJefatura: false } as const;

  it('el 1.er nivel es solo del auditor dueño, con las evidencias por validar', () => {
    const datos = { nivel: 'auditor', estadoHallazgo: 'evidencia_por_validar_auditor' } as const;
    expect(puedeRevisarEvidencias({ ...datos, ...base, actorEsDueno: true })).toEqual({
      permitido: true,
    });
    expect(puedeRevisarEvidencias({ ...datos, ...base })).toEqual({
      permitido: false,
      rechazo: { codigo: 'NO_CORRESPONDE' },
    });
    // Ni la Jefatura revisa en el 1.er nivel un hallazgo ajeno.
    expect(puedeRevisarEvidencias({ ...datos, ...base, actorEsJefatura: true }).permitido).toBe(
      false,
    );
  });

  it('el 2.º nivel es de la Jefatura, con las evidencias por aprobar', () => {
    const datos = { nivel: 'jefatura', estadoHallazgo: 'evidencia_por_aprobar_jefatura' } as const;
    expect(puedeRevisarEvidencias({ ...datos, ...base, actorEsJefatura: true }).permitido).toBe(
      true,
    );
    // El auditor dueño no aprueba el segundo nivel (CA-06.1).
    expect(puedeRevisarEvidencias({ ...datos, ...base, actorEsDueno: true })).toEqual({
      permitido: false,
      rechazo: { codigo: 'NO_CORRESPONDE' },
    });
  });

  it('cada nivel actúa solo en su estado', () => {
    expect(
      puedeRevisarEvidencias({
        nivel: 'auditor',
        estadoHallazgo: 'evidencia_por_aprobar_jefatura',
        actorEsDueno: true,
        actorEsJefatura: true,
      }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'evidencia_por_aprobar_jefatura' },
    });
    expect(
      puedeRevisarEvidencias({
        nivel: 'jefatura',
        estadoHallazgo: 'en_curso',
        actorEsDueno: true,
        actorEsJefatura: true,
      }).permitido,
    ).toBe(false);
  });
});

describe('resultadoDeValidar', () => {
  it('riesgo medio o bajo: el auditor cierra', () => {
    for (const riesgo of ['medio', 'bajo'] as const) {
      expect(resultadoDeValidar({ nivel: 'auditor', riesgo, duenoEsJefatura: false })).toBe(
        'cerrado',
      );
    }
  });

  it('riesgo alto: pasa a la Jefatura (SoD-4)', () => {
    expect(resultadoDeValidar({ nivel: 'auditor', riesgo: 'alto', duenoEsJefatura: false })).toBe(
      'pendiente_jefatura',
    );
  });

  it('riesgo alto con la Jefatura como dueña: ella valida y cierra (SoD-5)', () => {
    expect(resultadoDeValidar({ nivel: 'auditor', riesgo: 'alto', duenoEsJefatura: true })).toBe(
      'cerrado',
    );
  });

  it('el 2.º nivel siempre cierra', () => {
    expect(resultadoDeValidar({ nivel: 'jefatura', riesgo: 'alto', duenoEsJefatura: false })).toBe(
      'cerrado',
    );
  });
});

describe('puedeReabrirse', () => {
  const completado = {
    estadoHallazgo: 'completado',
    actorEsDueno: true,
    verificacionRegistrada: false,
  } as const;

  it('su dueño reabre un hallazgo completado', () => {
    expect(puedeReabrirse(completado)).toEqual({ permitido: true });
  });

  it('otro auditor no, ni uno que no está completado, ni uno ya verificado', () => {
    expect(puedeReabrirse({ ...completado, actorEsDueno: false })).toEqual({
      permitido: false,
      rechazo: { codigo: 'NO_CORRESPONDE' },
    });
    expect(puedeReabrirse({ ...completado, estadoHallazgo: 'en_curso' }).permitido).toBe(false);
    expect(puedeReabrirse({ ...completado, estadoHallazgo: 'riesgo_asumido' }).permitido).toBe(
      false,
    );
    expect(puedeReabrirse({ ...completado, verificacionRegistrada: true }).permitido).toBe(false);
  });
});

describe('requiereVerificacionPosterior', () => {
  it('solo los de riesgo alto', () => {
    expect(requiereVerificacionPosterior('alto')).toBe(true);
    expect(requiereVerificacionPosterior('medio')).toBe(false);
    expect(requiereVerificacionPosterior('bajo')).toBe(false);
  });
});
