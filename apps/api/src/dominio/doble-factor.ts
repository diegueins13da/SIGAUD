import type { ClaveRolBase, PoliticaDobleFactor } from '@sigaud/shared';

/** Roles de auditoría y administración, para los que el doble factor es obligatorio por defecto (08 §1). */
export const ROLES_CON_DOBLE_FACTOR_OBLIGATORIO: readonly ClaveRolBase[] = [
  'auditor',
  'jefatura_auditoria',
  'administrador',
];

export interface DatosExigenciaDobleFactor {
  readonly politica: PoliticaDobleFactor;
  readonly rolBase: ClaveRolBase;
  /** El Administrador marcó esta cuenta como obligada a usar el doble factor. */
  readonly cuentaMarcada: boolean;
  /** La persona ya activó y confirmó su aplicación autenticadora. */
  readonly inscrito: boolean;
}

/**
 * Decide si un ingreso necesita el código del doble factor. Quien ya lo activó siempre debe usarlo,
 * aunque la política sea opcional; de lo contrario, depende de la política y del rol.
 */
export function exigeDobleFactor(datos: DatosExigenciaDobleFactor): boolean {
  if (datos.inscrito || datos.cuentaMarcada) return true;
  switch (datos.politica) {
    case 'todos':
      return true;
    case 'roles_auditoria_y_administrador':
      return ROLES_CON_DOBLE_FACTOR_OBLIGATORIO.includes(datos.rolBase);
    case 'opcional':
      return false;
  }
}
