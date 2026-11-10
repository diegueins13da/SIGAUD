import { describe, expect, it } from 'vitest';
import type { Actor } from '../comun/actor.js';
import { esDueno, jefaturaEsDueno } from './propiedad.js';

const actor: Actor = {
  usuarioId: 'u-1',
  nombreCompleto: 'Andrés Molina',
  claveRol: 'auditor',
  rolBase: 'auditor',
};

describe('propiedad de informes y hallazgos (Q-09, Q-10)', () => {
  it('es dueño quien creó el informe o levantó el hallazgo', () => {
    expect(esDueno(actor, { duenoId: 'u-1' })).toBe(true);
    expect(esDueno(actor, { duenoId: 'u-2' })).toBe(false);
  });

  it('una entidad sin dueño registrado no pertenece a nadie', () => {
    expect(esDueno(actor, { duenoId: null })).toBe(false);
  });

  it('detecta cuando el dueño es la Jefatura (SoD-5)', () => {
    expect(jefaturaEsDueno({ duenoId: 'u-9' }, ['u-9'])).toBe(true);
    expect(jefaturaEsDueno({ duenoId: 'u-1' }, ['u-9'])).toBe(false);
    expect(jefaturaEsDueno({ duenoId: null }, ['u-9'])).toBe(false);
  });
});
