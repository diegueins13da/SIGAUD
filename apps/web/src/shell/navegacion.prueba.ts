import { CLAVES_ROL_BASE, PERMISOS_POR_ROL, type ClaveRolBase } from '@sigaud/shared';
import { describe, expect, it } from 'vitest';
import { elementosVisibles, rutaInicial } from './navegacion';

function claves(rol: ClaveRolBase): string[] {
  return elementosVisibles([...PERMISOS_POR_ROL[rol]]).map((elemento) => elemento.clave);
}

/** El menú de cada rol es el de 06 §2 "Navegación por rol". */
describe('menú por rol', () => {
  it('el Auditor ve Por aprobar, Dashboard, PAAR, Informes, Hallazgos y Reportes', () => {
    expect(claves('auditor')).toEqual([
      'porAprobar',
      'dashboard',
      'paar',
      'informes',
      'hallazgos',
      'reportes',
    ]);
  });

  it('la Jefatura de Auditoría ve lo mismo y además Configuración', () => {
    expect(claves('jefatura_auditoria')).toEqual([...claves('auditor'), 'configuracion']);
  });

  it('el Auditado solo ve sus pendientes y sus hallazgos', () => {
    expect(claves('auditado')).toEqual(['misPendientes', 'misHallazgos']);
  });

  it.each(['gerencia', 'organo_aprobador'] as const)(
    '%s ve Por aprobar, Dashboard, PAAR, Hallazgos y Reportes',
    (rol) => {
      expect(claves(rol)).toEqual(['porAprobar', 'dashboard', 'paar', 'hallazgos', 'reportes']);
    },
  );

  it('el Administrador solo ve las opciones de administración', () => {
    expect(claves('administrador')).toEqual([
      'cargos',
      'usuarios',
      'correo',
      'almacenamiento',
      'autenticacion',
      'reglasAlerta',
      'bitacora',
      'sistema',
    ]);
  });

  it('nadie ve una opción cuyo permiso no tiene', () => {
    for (const rol of CLAVES_ROL_BASE) {
      for (const elemento of elementosVisibles([...PERMISOS_POR_ROL[rol]])) {
        expect(PERMISOS_POR_ROL[rol].has(elemento.requiere), `${rol} ${elemento.clave}`).toBe(true);
      }
    }
  });
});

describe('rutaInicial', () => {
  it('lleva a la primera opción del menú', () => {
    expect(rutaInicial([...PERMISOS_POR_ROL.auditor])).toBe('/por-aprobar');
    expect(rutaInicial([...PERMISOS_POR_ROL.auditado])).toBe('/mis-pendientes');
    expect(rutaInicial([...PERMISOS_POR_ROL.administrador])).toBe('/administracion/cargos');
  });

  it('sin permisos lleva a la pantalla de sin acceso', () => {
    expect(rutaInicial([])).toBe('/sin-acceso');
  });
});
