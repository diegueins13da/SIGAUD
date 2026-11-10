import { describe, expect, it } from 'vitest';
import { MARCA_SECRETO_OCULTO, ocultarSecretos } from './ocultar-secretos.js';

describe('ocultarSecretos', () => {
  it('oculta contraseñas, secretos, tokens y hashes de contraseña a cualquier profundidad', () => {
    const resultado = ocultarSecretos({
      host: 'smtp.coac.test',
      contrasena: 'abc123',
      autenticacion: { usuario: 'sigaud', password: 'xyz', tokenCsrf: 't' },
      cuentas: [{ nombre: 'a', hashContrasena: '$argon2id$...' }],
      secretoEntra: 's',
    });
    expect(resultado).toEqual({
      host: 'smtp.coac.test',
      contrasena: MARCA_SECRETO_OCULTO,
      autenticacion: {
        usuario: 'sigaud',
        password: MARCA_SECRETO_OCULTO,
        tokenCsrf: MARCA_SECRETO_OCULTO,
      },
      cuentas: [{ nombre: 'a', hashContrasena: MARCA_SECRETO_OCULTO }],
      secretoEntra: MARCA_SECRETO_OCULTO,
    });
  });

  it('convierte fechas y enteros grandes a texto y conserva nulos y valores simples', () => {
    expect(
      ocultarSecretos({ en: new Date('2026-11-10T10:00:00Z'), id: 12n, nada: null, activo: true }),
    ).toEqual({ en: '2026-11-10T10:00:00.000Z', id: '12', nada: null, activo: true });
  });

  it('no modifica el objeto original', () => {
    const original = { contrasena: 'abc' };
    ocultarSecretos(original);
    expect(original.contrasena).toBe('abc');
  });
});
