import { describe, expect, it } from 'vitest';
import { dejaSinAdministrador, normalizarNombrePersona } from './usuario.js';

describe('normalizarNombrePersona', () => {
  it('ignora tildes, mayúsculas y espacios repetidos', () => {
    expect(normalizarNombrePersona('  José   PÉREZ ')).toBe('jose perez');
    expect(normalizarNombrePersona('jose perez')).toBe('jose perez');
  });

  it('conserva la eñe como letra distinta de la n', () => {
    // La eñe es una letra del español: «Muñoz» y «Munoz» no son la misma persona por la tilde sola.
    expect(normalizarNombrePersona('Muñoz')).not.toBe(normalizarNombrePersona('Munoz'));
  });
});

describe('dejaSinAdministrador', () => {
  it('solo ocurre si se afecta al único Administrador activo', () => {
    expect(dejaSinAdministrador(1, true)).toBe(true);
    expect(dejaSinAdministrador(2, true)).toBe(false);
    expect(dejaSinAdministrador(1, false)).toBe(false);
  });
});
