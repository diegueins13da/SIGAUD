import { describe, expect, it } from 'vitest';
import { escaparFiltroLdap, filtroDeUsuario, usuarioLdapValido } from './ldap.servicio.js';

describe('escaparFiltroLdap (RFC 4515)', () => {
  it('escapa los caracteres que alterarían el filtro', () => {
    expect(escaparFiltroLdap('maria')).toBe('maria');
    expect(escaparFiltroLdap('a*b')).toBe('a\\2ab');
    expect(escaparFiltroLdap('a(b)c')).toBe('a\\28b\\29c');
    expect(escaparFiltroLdap('a\\b')).toBe('a\\5cb');
    expect(escaparFiltroLdap('a\u0000b')).toBe('a\\00b');
  });

  it('una inyección queda convertida en texto inofensivo', () => {
    const malicioso = '*)(uid=*))(|(uid=*';
    const filtro = filtroDeUsuario('(sAMAccountName={usuario})', malicioso);
    expect(filtro).toBe('(sAMAccountName=\\2a\\29\\28uid=\\2a\\29\\29\\28|\\28uid=\\2a)');
    // Los paréntesis que quedan sin escapar son solo los de la plantilla.
    expect(filtro.replaceAll('\\28', '').replaceAll('\\29', '').match(/[()]/g)).toHaveLength(2);
  });

  it('reemplaza todas las apariciones de {usuario}', () => {
    expect(filtroDeUsuario('(|(uid={usuario})(mail={usuario}@coop.test))', 'ana')).toBe(
      '(|(uid=ana)(mail=ana@coop.test))',
    );
  });
});

describe('usuarioLdapValido', () => {
  it('acepta un nombre normal y rechaza lo vacío, lo muy largo y los caracteres de control', () => {
    expect(usuarioLdapValido('mcastillo')).toBe(true);
    expect(usuarioLdapValido('')).toBe(false);
    expect(usuarioLdapValido('x'.repeat(101))).toBe(false);
    expect(usuarioLdapValido('a\nb')).toBe(false);
    expect(usuarioLdapValido('a\u0000b')).toBe(false);
  });
});
