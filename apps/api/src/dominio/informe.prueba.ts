import { describe, expect, it } from 'vitest';
import {
  aplicarPatronCodigo,
  faltantesParaEmitir,
  puedeDevolverse,
  puedeEmitirse,
  puedeEnviarseARevision,
  puedeModificarse,
  puedeQuitarsePapel,
  puedeRetirarse,
  puedeRevertirseEmision,
  puedeRevisarsePapel,
  siguienteConsecutivo,
} from './informe.js';

const completo = { papelesTotal: 3, papelesRevisados: 3, reunionRegistrada: true };

describe('puedeModificarse', () => {
  it.each(['borrador', 'devuelto'] as const)('un informe %s se modifica', (estado) => {
    expect(puedeModificarse(estado)).toEqual({ permitido: true });
  });

  it.each(['en_revision', 'emitido'] as const)('un informe %s no se modifica', (estado) => {
    expect(puedeModificarse(estado)).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: estado },
    });
  });
});

describe('puedeEnviarseARevision', () => {
  it('lo envían el borrador y el devuelto de un Auditor', () => {
    expect(puedeEnviarseARevision('borrador', false)).toEqual({ permitido: true });
    expect(puedeEnviarseARevision('devuelto', false)).toEqual({ permitido: true });
  });

  it('el informe de la Jefatura no pasa por revisión', () => {
    expect(puedeEnviarseARevision('borrador', true)).toEqual({
      permitido: false,
      rechazo: { codigo: 'SIN_REVISION' },
    });
  });

  it('un informe en revisión o emitido no se vuelve a enviar', () => {
    expect(puedeEnviarseARevision('en_revision', false).permitido).toBe(false);
    expect(puedeEnviarseARevision('emitido', false).permitido).toBe(false);
  });
});

describe('puedeRetirarse', () => {
  it('solo se retira un informe en revisión', () => {
    expect(puedeRetirarse('en_revision')).toEqual({ permitido: true });
    expect(puedeRetirarse('borrador').permitido).toBe(false);
    expect(puedeRetirarse('emitido').permitido).toBe(false);
  });
});

describe('puedeDevolverse', () => {
  it('lo devuelve quien lo revisa, desde en revisión', () => {
    expect(puedeDevolverse('en_revision', false)).toEqual({ permitido: true });
  });

  it('nadie devuelve su propio informe (SoD-5)', () => {
    expect(puedeDevolverse('en_revision', true)).toEqual({
      permitido: false,
      rechazo: { codigo: 'VIOLACION_SEGREGACION' },
    });
  });

  it('fuera de revisión no hay nada que devolver', () => {
    expect(puedeDevolverse('borrador', false).permitido).toBe(false);
  });
});

describe('faltantesParaEmitir', () => {
  it('no falta nada con todos los papeles revisados y la reunión registrada', () => {
    expect(faltantesParaEmitir(completo)).toEqual([]);
  });

  it('indica los papeles sin visto bueno y la reunión que falta', () => {
    expect(
      faltantesParaEmitir({ papelesTotal: 3, papelesRevisados: 2, reunionRegistrada: false }),
    ).toEqual(['papeles', 'reunion_cierre']);
    expect(faltantesParaEmitir({ ...completo, reunionRegistrada: false })).toEqual([
      'reunion_cierre',
    ]);
  });
});

describe('puedeEmitirse', () => {
  const deAuditor = {
    estado: 'en_revision',
    duenoEsJefatura: false,
    actorEsDueno: false,
    preparacion: completo,
  } as const;

  it('un informe de un Auditor, en revisión y completo, se emite', () => {
    expect(puedeEmitirse(deAuditor)).toEqual({ permitido: true });
  });

  it('un informe de un Auditor no se emite desde borrador', () => {
    expect(puedeEmitirse({ ...deAuditor, estado: 'borrador' })).toEqual({
      permitido: false,
      rechazo: { codigo: 'TRANSICION_INVALIDA', estadoActual: 'borrador' },
    });
  });

  it('el informe de la Jefatura se emite desde borrador, sin revisión, aunque lo emita su dueña', () => {
    expect(
      puedeEmitirse({
        ...deAuditor,
        estado: 'borrador',
        duenoEsJefatura: true,
        actorEsDueno: true,
      }),
    ).toEqual({ permitido: true });
    expect(
      puedeEmitirse({ ...deAuditor, estado: 'en_revision', duenoEsJefatura: true }).permitido,
    ).toBe(false);
  });

  it('quien preparó el informe de un Auditor no lo emite', () => {
    expect(puedeEmitirse({ ...deAuditor, actorEsDueno: true })).toEqual({
      permitido: false,
      rechazo: { codigo: 'VIOLACION_SEGREGACION' },
    });
  });

  it('con requisitos pendientes responde INFORME_NO_LISTO con lo que falta (CA-04.1)', () => {
    expect(
      puedeEmitirse({
        ...deAuditor,
        preparacion: { papelesTotal: 2, papelesRevisados: 1, reunionRegistrada: false },
      }),
    ).toEqual({
      permitido: false,
      rechazo: { codigo: 'INFORME_NO_LISTO', faltantes: ['papeles', 'reunion_cierre'] },
    });
  });

  it('un informe ya emitido no se emite otra vez', () => {
    expect(puedeEmitirse({ ...deAuditor, estado: 'emitido' }).permitido).toBe(false);
  });
});

describe('puedeRevertirseEmision', () => {
  it('se revierte si ningún responsable actuó', () => {
    expect(puedeRevertirseEmision('emitido', false)).toEqual({ permitido: true });
  });

  it('con actividad de algún responsable responde INFORME_CON_ACTIVIDAD (CA-04.3)', () => {
    expect(puedeRevertirseEmision('emitido', true)).toEqual({
      permitido: false,
      rechazo: { codigo: 'INFORME_CON_ACTIVIDAD' },
    });
  });

  it('solo se revierte un informe emitido', () => {
    expect(puedeRevertirseEmision('borrador', false).permitido).toBe(false);
  });
});

describe('papeles de trabajo', () => {
  it('un papel con visto bueno no se quita', () => {
    expect(puedeQuitarsePapel(false)).toBe(true);
    expect(puedeQuitarsePapel(true)).toBe(false);
  });

  it('nadie revisa el papel que subió, salvo en un informe de la Jefatura', () => {
    expect(puedeRevisarsePapel('a', 'b', false)).toBe(true);
    expect(puedeRevisarsePapel('a', 'a', false)).toBe(false);
    expect(puedeRevisarsePapel('a', 'a', true)).toBe(true);
  });
});

describe('códigos de informe', () => {
  it('reemplaza el año y el consecutivo del patrón', () => {
    expect(aplicarPatronCodigo('INF{aaaa}-{n}', 2026, 7)).toBe('INF2026-7');
    expect(aplicarPatronCodigo('AI-{aaaa}/{n}', 2027, 12)).toBe('AI-2027/12');
  });

  it('el siguiente consecutivo es el mayor del año más uno', () => {
    expect(siguienteConsecutivo('INF{aaaa}-{n}', 2026, [])).toBe(1);
    expect(
      siguienteConsecutivo('INF{aaaa}-{n}', 2026, ['INF2026-1', 'INF2026-9', 'INF2026-3']),
    ).toBe(10);
  });

  it('ignora los códigos de otro año, de otro patrón o escritos a mano', () => {
    expect(
      siguienteConsecutivo('INF{aaaa}-{n}', 2026, ['INF2025-40', 'INT2026-5', 'INF2026-especial']),
    ).toBe(1);
  });

  it('los caracteres especiales del patrón se toman literalmente', () => {
    expect(siguienteConsecutivo('AI.{aaaa}+{n}', 2026, ['AI.2026+4', 'AIx2026+8'])).toBe(5);
  });
});
