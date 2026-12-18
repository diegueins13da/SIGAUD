import { describe, expect, it } from 'vitest';
import { CLAVES_ROL_BASE } from './enumeraciones.js';
import {
  PERMISOS,
  PERMISOS_DE_CONTENIDO_DE_AUDITORIA,
  PERMISOS_POR_ROL,
  permisosEfectivos,
  rolesConPermiso,
  tienePermiso,
} from './permisos.js';

describe('doble rol Jefatura + Auditor (ADR-085)', () => {
  it('sin el doble rol, la Jefatura conserva solo sus permisos', () => {
    expect(permisosEfectivos('jefatura_auditoria', false)).toEqual(
      PERMISOS_POR_ROL.jefatura_auditoria,
    );
  });

  it('con el doble rol suma los permisos del Auditor y no quita los de la Jefatura', () => {
    const efectivos = permisosEfectivos('jefatura_auditoria', true);
    for (const permiso of PERMISOS_POR_ROL.auditor)
      expect(efectivos.has(permiso), permiso).toBe(true);
    for (const permiso of PERMISOS_POR_ROL.jefatura_auditoria) {
      expect(efectivos.has(permiso), permiso).toBe(true);
    }
  });

  it('el doble rol no da permisos de administración ni de otros roles', () => {
    const efectivos = permisosEfectivos('jefatura_auditoria', true);
    expect(efectivos.has('sistema.administrar')).toBe(false);
    expect(efectivos.has('informe.dar_acuse')).toBe(false);
  });
});

describe('matriz de permisos (02 §2)', () => {
  it('todo permiso lo tiene al menos un rol y no hay permisos repetidos', () => {
    expect(new Set(PERMISOS).size).toBe(PERMISOS.length);
    for (const permiso of PERMISOS) {
      expect(rolesConPermiso(permiso).length, permiso).toBeGreaterThan(0);
    }
  });

  it('SoD-2: el Administrador no tiene ningún permiso sobre el contenido de auditoría', () => {
    for (const permiso of PERMISOS_DE_CONTENIDO_DE_AUDITORIA) {
      expect(tienePermiso('administrador', permiso), permiso).toBe(false);
    }
    expect([...PERMISOS_POR_ROL.administrador].sort()).toEqual([
      'bitacora_sistema.ver',
      'responsables.administrar',
      'sistema.administrar',
      'usuarios.crear_local',
    ]);
  });

  it('solo la Jefatura aprueba el PAAR, emite informes y certifica accesos', () => {
    for (const permiso of [
      'plan.aprobar',
      'plan.anular_aprobacion',
      'informe.emitir',
      'papel_trabajo.revisar',
      'revision_acceso.certificar',
      'configuracion_auditoria.administrar',
      'evidencia.aprobar_cierre',
      'plan_accion.aprobar_fuera_de_plazo',
    ] as const) {
      expect(rolesConPermiso(permiso), permiso).toEqual(['jefatura_auditoria']);
    }
  });

  it('SoD-7: ningún auditor aprueba un riesgo asumido; lo aprueba la Gerencia y lo conoce el órgano aprobador', () => {
    expect(rolesConPermiso('riesgo_asumido.aprobar')).toEqual(['gerencia']);
    expect(rolesConPermiso('riesgo_asumido.tomar_conocimiento')).toEqual(['organo_aprobador']);
  });

  it('el rol que envía un informe a revisión no es el que lo emite', () => {
    const rolesQueEnvian = rolesConPermiso('informe.enviar_revision');
    const rolesQueEmiten = rolesConPermiso('informe.emitir');
    expect(rolesQueEnvian.filter((rol) => rolesQueEmiten.includes(rol))).toEqual([]);
  });

  it('solo el auditado responde hallazgos, sube evidencias y pide reprogramaciones', () => {
    for (const permiso of [
      'hallazgo.responder',
      'avance.actualizar',
      'evidencia.subir',
      'evidencia.enviar',
      'reprogramacion.solicitar',
      'encuesta.responder',
    ] as const) {
      expect(rolesConPermiso(permiso), permiso).toEqual(['auditado']);
    }
  });

  it('el auditado no ve el PAAR ni los informes; Gerencia y órgano aprobador solo consultan y dan acuse', () => {
    expect(tienePermiso('auditado', 'plan.ver')).toBe(false);
    expect(tienePermiso('auditado', 'informe.ver')).toBe(false);
    for (const rol of ['gerencia', 'organo_aprobador'] as const) {
      expect(tienePermiso(rol, 'plan.ver')).toBe(true);
      expect(tienePermiso(rol, 'informe.crear')).toBe(false);
      expect(tienePermiso(rol, 'hallazgo.crear')).toBe(false);
      expect(tienePermiso(rol, 'informe.dar_acuse')).toBe(true);
    }
  });

  it('la 1.ª reprogramación la aprueba un auditor y la 3.ª, la Gerencia', () => {
    expect(rolesConPermiso('reprogramacion.aprobar')).toEqual([
      'auditor',
      'jefatura_auditoria',
      'gerencia',
    ]);
  });

  it('el Auditor puede crear y revisar hallazgos propios, pero no emitir ni aprobar el PAAR', () => {
    expect(tienePermiso('auditor', 'hallazgo.crear')).toBe(true);
    expect(tienePermiso('auditor', 'plan_accion.aprobar')).toBe(true);
    expect(tienePermiso('auditor', 'informe.emitir')).toBe(false);
    expect(tienePermiso('auditor', 'plan.aprobar')).toBe(false);
  });

  it('cada rol base con permisos los tiene definidos; el rol Usuario no tiene ninguno (ADR-099)', () => {
    for (const rol of CLAVES_ROL_BASE) {
      if (rol === 'usuario') {
        expect(PERMISOS_POR_ROL[rol].size, rol).toBe(0);
        continue;
      }
      expect(PERMISOS_POR_ROL[rol].size, rol).toBeGreaterThan(0);
    }
  });
});
