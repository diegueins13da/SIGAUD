import { describe, expect, it } from 'vitest';
import { siguienteCodigoIntegrante } from './codigo-integrante.js';

describe('siguienteCodigoIntegrante', () => {
  it('empieza en A1 cuando el equipo está vacío', () => {
    expect(siguienteCodigoIntegrante([], false)).toBe('A1');
  });

  it('toma el siguiente número libre a partir del mayor existente', () => {
    expect(siguienteCodigoIntegrante(['A1', 'A2'], false)).toBe('A3');
    expect(siguienteCodigoIntegrante(['A1', 'A9', 'A3'], false)).toBe('A10');
  });

  it('ignora los códigos que no siguen la numeración A', () => {
    expect(siguienteCodigoIntegrante(['AI', 'JA'], false)).toBe('A1');
  });

  it('asigna AI a la Jefatura cuando el código está libre', () => {
    expect(siguienteCodigoIntegrante(['A1'], true)).toBe('AI');
  });

  it('si AI ya está ocupado, la Jefatura sigue la numeración A', () => {
    expect(siguienteCodigoIntegrante(['AI', 'A1'], true)).toBe('A2');
  });
});
