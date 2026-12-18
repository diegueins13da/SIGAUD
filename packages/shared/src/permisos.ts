/* eslint-disable security/detect-object-injection -- las claves son uniones de textos tipadas, nunca datos del usuario */
import type { ClaveRolBase } from './enumeraciones.js';

/**
 * Permisos de la aplicación y matriz de permisos por rol base. Es la fuente única de
 * `docs/02_FLUJOS_DE_USUARIO.md` §2. Un permiso concedido aquí es necesario pero no siempre
 * suficiente: la política del caso de uso agrega las condiciones (dueño del informe o del hallazgo,
 * nivel de reprogramación, segregación de funciones).
 */
export const PERMISOS = [
  // Consulta
  'tablero.ver',
  /** El panel de su propia área: lo ve el Auditado (solo sus cargos), no el dashboard gerencial. */
  'tablero.ver_mi_area',
  'informe.ver',
  'hallazgo.ver',
  // PAAR
  'plan.ver',
  'plan.crear',
  'plan.editar_borrador',
  'plan.editar_matriz',
  'plan.eliminar_borrador',
  'plan.aprobar',
  'plan.anular_aprobacion',
  'plan.registrar_envio',
  'plan.solicitar_cambio',
  'plan.resolver_cambio',
  'actividad.iniciar',
  'actividad.cerrar',
  'actividad.aprobar_programa',
  // Informes
  'informe.crear',
  'informe.editar_borrador',
  'informe.eliminar_borrador',
  'informe.enviar_revision',
  'informe.retirar',
  'informe.emitir',
  'informe.devolver',
  'informe.revertir_emision',
  'informe.registrar_reunion_cierre',
  'informe.dar_acuse',
  'papel_trabajo.subir',
  'papel_trabajo.quitar',
  'papel_trabajo.revisar',
  // Hallazgos
  'hallazgo.crear',
  'hallazgo.editar',
  'hallazgo.eliminar',
  'hallazgo.responder',
  'plan_accion.aprobar',
  'plan_accion.aprobar_fuera_de_plazo',
  'riesgo_asumido.aprobar',
  'riesgo_asumido.tomar_conocimiento',
  'avance.actualizar',
  'evidencia.subir',
  'evidencia.enviar',
  'evidencia.validar',
  'evidencia.aprobar_cierre',
  'reprogramacion.solicitar',
  'reprogramacion.aprobar',
  'verificacion.registrar',
  'hallazgo.reabrir',
  // Seguimiento y administración
  'trimestral.enviar',
  'trimestral.tomar_conocimiento',
  'encuesta.responder',
  'revision_acceso.certificar',
  'configuracion_auditoria.administrar',
  'usuarios.crear_local',
  'responsables.administrar',
  'sistema.administrar',
  'bitacora_sistema.ver',
] as const;

export type Permiso = (typeof PERMISOS)[number];

type MatrizPermisos = Readonly<Record<Permiso, readonly ClaveRolBase[]>>;

// Abreviaturas locales para que la matriz quepa en una línea por permiso.
const AUDITOR = 'auditor';
const JEFATURA = 'jefatura_auditoria';
const AUDITADO = 'auditado';
const GERENCIA = 'gerencia';
const ORGANO = 'organo_aprobador';
const ADMINISTRADOR = 'administrador';
// El rol Usuario no tiene permisos de auditoría: no aparece en la matriz (ADR-099).

const ROLES_POR_PERMISO: MatrizPermisos = {
  'tablero.ver': [AUDITOR, JEFATURA, GERENCIA, ORGANO],
  'tablero.ver_mi_area': [AUDITADO],
  'informe.ver': [AUDITOR, JEFATURA, GERENCIA, ORGANO],
  'hallazgo.ver': [AUDITOR, JEFATURA, AUDITADO, GERENCIA, ORGANO],

  'plan.ver': [AUDITOR, JEFATURA, GERENCIA, ORGANO],
  'plan.crear': [AUDITOR, JEFATURA],
  'plan.editar_borrador': [AUDITOR, JEFATURA],
  'plan.editar_matriz': [JEFATURA],
  'plan.eliminar_borrador': [AUDITOR, JEFATURA],
  'plan.aprobar': [JEFATURA],
  'plan.anular_aprobacion': [JEFATURA],
  'plan.registrar_envio': [JEFATURA],
  'plan.solicitar_cambio': [AUDITOR, JEFATURA],
  'plan.resolver_cambio': [JEFATURA],
  'actividad.iniciar': [AUDITOR, JEFATURA],
  'actividad.cerrar': [AUDITOR, JEFATURA],
  'actividad.aprobar_programa': [JEFATURA],

  'informe.crear': [AUDITOR, JEFATURA],
  'informe.editar_borrador': [AUDITOR, JEFATURA],
  'informe.eliminar_borrador': [AUDITOR, JEFATURA],
  'informe.enviar_revision': [AUDITOR],
  'informe.retirar': [AUDITOR],
  'informe.emitir': [JEFATURA],
  'informe.devolver': [JEFATURA],
  'informe.revertir_emision': [JEFATURA],
  'informe.registrar_reunion_cierre': [AUDITOR, JEFATURA],
  'informe.dar_acuse': [GERENCIA, ORGANO],
  'papel_trabajo.subir': [AUDITOR, JEFATURA],
  'papel_trabajo.quitar': [AUDITOR, JEFATURA],
  'papel_trabajo.revisar': [JEFATURA],

  'hallazgo.crear': [AUDITOR, JEFATURA],
  'hallazgo.editar': [AUDITOR, JEFATURA],
  'hallazgo.eliminar': [AUDITOR, JEFATURA],
  'hallazgo.responder': [AUDITADO],
  'plan_accion.aprobar': [AUDITOR, JEFATURA],
  'plan_accion.aprobar_fuera_de_plazo': [JEFATURA],
  'riesgo_asumido.aprobar': [GERENCIA],
  'riesgo_asumido.tomar_conocimiento': [ORGANO],
  'avance.actualizar': [AUDITADO],
  'evidencia.subir': [AUDITADO],
  'evidencia.enviar': [AUDITADO],
  'evidencia.validar': [AUDITOR, JEFATURA],
  'evidencia.aprobar_cierre': [JEFATURA],
  'reprogramacion.solicitar': [AUDITADO],
  'reprogramacion.aprobar': [AUDITOR, JEFATURA, GERENCIA],
  'verificacion.registrar': [AUDITOR, JEFATURA],
  'hallazgo.reabrir': [AUDITOR, JEFATURA],

  'trimestral.enviar': [JEFATURA],
  'trimestral.tomar_conocimiento': [ORGANO],
  'encuesta.responder': [AUDITADO],
  'revision_acceso.certificar': [JEFATURA],
  'configuracion_auditoria.administrar': [JEFATURA],
  // La Jefatura crea cuentas locales (no de Administrador: lo impide el servicio). Queda en la bitácora con su nombre.
  'usuarios.crear_local': [ADMINISTRADOR, JEFATURA],
  // Cambiar el responsable de un área y designar suplentes (ADR-096). Solo el Administrador lo hace: la Jefatura no
  // administra personas ni áreas (ADR-101). Crear o renombrar áreas sigue solo con sistema.administrar.
  'responsables.administrar': [ADMINISTRADOR],
  'sistema.administrar': [ADMINISTRADOR],
  'bitacora_sistema.ver': [ADMINISTRADOR],
};

/** Permisos de cada rol base, derivados de la matriz anterior. */
export const PERMISOS_POR_ROL: Readonly<Record<ClaveRolBase, ReadonlySet<Permiso>>> = (() => {
  const roles: ClaveRolBase[] = [
    AUDITOR,
    JEFATURA,
    AUDITADO,
    GERENCIA,
    ORGANO,
    ADMINISTRADOR,
    'usuario',
  ];
  const resultado = {} as Record<ClaveRolBase, ReadonlySet<Permiso>>;
  for (const rol of roles) {
    resultado[rol] = new Set(
      PERMISOS.filter((permiso) => ROLES_POR_PERMISO[permiso].includes(rol)),
    );
  }
  return resultado;
})();

export function tienePermiso(rol: ClaveRolBase, permiso: Permiso): boolean {
  return PERMISOS_POR_ROL[rol].has(permiso);
}

/**
 * Permisos efectivos de una persona. Si la Jefatura de Auditoría es también auditora (ADR-085), suma los
 * permisos del rol Auditor. La segregación de funciones no depende del rol sino de quién creó cada cosa.
 */
export function permisosEfectivos(
  rol: ClaveRolBase,
  auditorAdicional: boolean,
): ReadonlySet<Permiso> {
  if (!auditorAdicional) return PERMISOS_POR_ROL[rol];
  return new Set([...PERMISOS_POR_ROL[rol], ...PERMISOS_POR_ROL[AUDITOR]]);
}

/** Roles base que tienen el permiso (útil para pruebas y mensajes). */
export function rolesConPermiso(permiso: Permiso): readonly ClaveRolBase[] {
  return ROLES_POR_PERMISO[permiso];
}

/** El Administrador no accede al contenido de auditoría (SoD-2): estos permisos nunca se le conceden. */
// El Administrador conserva la gestión de cuentas (usuarios.crear_local, ADR-084): no es contenido de auditoría.
export const PERMISOS_DE_CONTENIDO_DE_AUDITORIA: readonly Permiso[] = PERMISOS.filter(
  (permiso) =>
    permiso !== 'sistema.administrar' &&
    permiso !== 'bitacora_sistema.ver' &&
    permiso !== 'usuarios.crear_local' &&
    permiso !== 'responsables.administrar',
);
