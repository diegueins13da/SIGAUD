import { CLAVES_ROL_BASE, PERMISOS_POR_ROL, type ClaveRolBase } from '@sigaud/shared';
import { describe, expect, it } from 'vitest';
import { elementosVisibles, rutaInicial } from './navegacion';

function claves(rol: ClaveRolBase): string[] {
  return elementosVisibles([...PERMISOS_POR_ROL[rol]]).map((elemento) => elemento.clave);
}

/** El menú de cada rol es el de 06 §2 "Navegación por rol". */
describe('menú por rol', () => {
  it('el Auditor ve Dashboard, PAAR, Informes, Hallazgos, Reportes y el Informe trimestral', () => {
    expect(claves('auditor')).toEqual([
      'dashboard',
      'paar',
      'informes',
      'hallazgos',
      'reportes',
      'trimestral',
    ]);
  });

  it('la Jefatura de Auditoría ve lo mismo y además la Revisión de accesos y Configuración (ADR-101: no ve Personas y áreas) (la bitácora es solo del Administrador, ADR-075)', () => {
    expect(claves('jefatura_auditoria')).toEqual([
      ...claves('auditor'),
      'revisionAccesos',
      'configuracion',
    ]);
  });

  it('el Auditado ve su panel y sus hallazgos, y entra por su panel', () => {
    expect(claves('auditado')).toEqual(['miPanel', 'misHallazgos']);
    expect(rutaInicial([...PERMISOS_POR_ROL.auditado])).toBe('/mi-panel');
  });

  it.each(['gerencia', 'organo_aprobador'] as const)(
    '%s ve Dashboard, PAAR, Informes, Hallazgos, Reportes y el Informe trimestral',
    (rol) => {
      expect(claves(rol)).toEqual([
        'dashboard',
        'paar',
        'informes',
        'hallazgos',
        'reportes',
        'trimestral',
      ]);
    },
  );

  it('el Administrador solo ve las opciones de administración', () => {
    expect(claves('administrador')).toEqual([
      'personas',
      'correo',
      'almacenamiento',
      'respaldos',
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
    expect(rutaInicial([...PERMISOS_POR_ROL.auditor])).toBe('/dashboard');
    expect(rutaInicial([...PERMISOS_POR_ROL.auditado])).toBe('/mi-panel');
    expect(rutaInicial([...PERMISOS_POR_ROL.administrador])).toBe('/administracion/personas');
  });

  it('cada rol llega a su página de inicio', () => {
    expect(rutaInicial([...PERMISOS_POR_ROL.administrador], 'administrador')).toBe(
      '/administracion/sistema',
    );
    expect(rutaInicial([...PERMISOS_POR_ROL.auditor], 'auditor')).toBe('/dashboard');
    expect(rutaInicial([...PERMISOS_POR_ROL.jefatura_auditoria], 'jefatura_auditoria')).toBe(
      '/dashboard',
    );
    expect(rutaInicial([...PERMISOS_POR_ROL.auditado], 'auditado')).toBe('/mi-panel');
    expect(rutaInicial([...PERMISOS_POR_ROL.gerencia], 'gerencia')).toBe('/dashboard');
    expect(rutaInicial([...PERMISOS_POR_ROL.organo_aprobador], 'organo_aprobador')).toBe(
      '/informes',
    );
  });

  it('si la página de inicio del rol no le corresponde por permisos, usa la primera del menú', () => {
    expect(rutaInicial([...PERMISOS_POR_ROL.auditado], 'administrador')).toBe('/mi-panel');
    expect(rutaInicial([...PERMISOS_POR_ROL.auditor], 'rol_propio')).toBe('/dashboard');
  });

  it('sin permisos lleva a la pantalla de sin acceso', () => {
    expect(rutaInicial([])).toBe('/sin-acceso');
  });
});
