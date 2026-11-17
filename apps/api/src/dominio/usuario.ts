/**
 * Reglas de la administración de usuarios (RF-100, SoD-1). Funciones puras, con pruebas: el servicio las usa antes de
 * tocar la base de datos.
 */

/**
 * Forma comparable del nombre de una persona: sin tildes, en minúsculas y con los espacios normalizados. Sirve para
 * detectar a la misma persona aunque la hayan escrito distinto («José  PÉREZ» y «jose perez»).
 */
export function normalizarNombrePersona(nombre: string): string {
  return nombre
    .toLowerCase()
    .replaceAll('ñ', '|enie|') // la eñe es una letra del español: no se confunde con la n
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll('|enie|', 'ñ')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

/**
 * ¿La acción dejaría a la instalación sin Administrador activo? `afectaAdministradorActivo` indica si la persona
 * sobre la que se actúa hoy es un Administrador activo y la acción lo desactiva, elimina o le cambia el rol.
 */
export function dejaSinAdministrador(
  administradoresActivos: number,
  afectaAdministradorActivo: boolean,
): boolean {
  return afectaAdministradorActivo && administradoresActivos <= 1;
}

/** Horas que sirve el enlace con el que una persona define su contraseña por primera vez o la restablece el Administrador. */
export const HORAS_DE_VIGENCIA_DEL_ENLACE_DE_CONTRASENA = 72;
