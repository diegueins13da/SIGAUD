import { describe, expect, it } from 'vitest';
import { personaDeEntrada } from './ldap.servicio.js';

describe('personaDeEntrada (sincronización con el directorio)', () => {
  it('convierte la entrada del directorio en una persona con sus atributos', () => {
    const persona = personaDeEntrada({
      dn: 'CN=Ana Torres,OU=Auditoria,DC=coop,DC=local',
      sAMAccountName: 'atorres',
      displayName: 'Ana Torres',
      mail: 'atorres@coop.test',
      userAccountControl: '512',
      title: 'Auditora senior',
      department: 'Auditoría interna',
      telephoneNumber: '022345678',
    });

    expect(persona).toEqual({
      dn: 'CN=Ana Torres,OU=Auditoria,DC=coop,DC=local',
      usuario: 'atorres',
      nombreCompleto: 'Ana Torres',
      correo: 'atorres@coop.test',
      activa: true,
      atributos: {
        cargo: 'Auditora senior',
        departamento: 'Auditoría interna',
        telefono: '022345678',
        oficina: null,
      },
    });
  });

  it('marca como inactiva la cuenta deshabilitada en el directorio (bit 0x0002)', () => {
    const persona = personaDeEntrada({
      dn: 'CN=Luis Peña,OU=Auditoria,DC=coop,DC=local',
      sAMAccountName: 'lpena',
      cn: 'Luis Peña',
      userAccountControl: '514',
    });

    expect(persona?.activa).toBe(false);
    expect(persona?.nombreCompleto).toBe('Luis Peña');
  });

  it('usa el nombre común cuando no hay nombre para mostrar', () => {
    const persona = personaDeEntrada({
      dn: 'CN=Rosa Vega,DC=coop,DC=local',
      sAMAccountName: 'rvega',
      cn: 'Rosa Vega',
      userAccountControl: '512',
    });

    expect(persona?.nombreCompleto).toBe('Rosa Vega');
    expect(persona?.correo).toBeNull();
  });

  it('no sincroniza una entrada sin nombre de inicio de sesión', () => {
    expect(
      personaDeEntrada({ dn: 'CN=Grupo Auditoria,DC=coop,DC=local', cn: 'Grupo Auditoria' }),
    ).toBeNull();
  });
});
