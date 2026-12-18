import type { Permiso } from '@sigaud/shared';
import {
  BarChart3,
  CalendarRange,
  ClipboardCheck,
  DatabaseBackup,
  ClipboardList,
  FileText,
  HardDrive,
  LayoutDashboard,
  ListChecks,
  Mail,
  Bell,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface ElementoNavegacion {
  /** Clave del texto en `navegacion.*` de `es.json`. */
  clave: string;
  ruta: string;
  icono: LucideIcon;
  /** Permiso que da acceso (02 §2). Los permisos vienen de `GET /autenticacion/sesion`. */
  requiere: Permiso;
  /** La opción se oculta si la persona tiene este permiso: el Auditado ve "Mis hallazgos", no "Hallazgos". */
  ocultarSiTiene?: Permiso;
  /** La pantalla aún no está construida: el menú lo dice («Pronto») para que nadie entre a una pantalla vacía sin saberlo. */
  proximamente?: boolean;
}

/**
 * Menú de la barra lateral (06 §2). Se decide por permisos y no por el nombre del rol, porque la
 * cooperativa puede renombrar los roles (RF-96) y el menú debe seguir el comportamiento, no el texto.
 */
export const ELEMENTOS_NAVEGACION: readonly ElementoNavegacion[] = [
  { clave: 'dashboard', ruta: '/dashboard', icono: LayoutDashboard, requiere: 'tablero.ver' },
  // El panel del Auditado: solo su área, sin las cifras gerenciales del dashboard.
  { clave: 'miPanel', ruta: '/mi-panel', icono: LayoutDashboard, requiere: 'tablero.ver_mi_area' },
  { clave: 'paar', ruta: '/paar', icono: ClipboardList, requiere: 'plan.ver' },
  // Los informes los ven quienes los elaboran y también la Gerencia y el órgano aprobador, que dan su acuse allí (ADR-056).
  { clave: 'informes', ruta: '/informes', icono: FileText, requiere: 'informe.ver' },
  {
    clave: 'hallazgos',
    ruta: '/hallazgos',
    icono: ListChecks,
    requiere: 'hallazgo.ver',
    ocultarSiTiene: 'avance.actualizar',
  },
  {
    clave: 'misHallazgos',
    ruta: '/mis-hallazgos',
    icono: ListChecks,
    requiere: 'avance.actualizar',
  },
  {
    clave: 'reportes',
    ruta: '/reportes',
    icono: BarChart3,
    requiere: 'informe.ver',
  },
  {
    clave: 'trimestral',
    ruta: '/trimestral',
    icono: CalendarRange,
    requiere: 'tablero.ver',
  },
  {
    clave: 'revisionAccesos',
    ruta: '/revision-accesos',
    icono: ClipboardCheck,
    requiere: 'revision_acceso.certificar',
  },
  {
    clave: 'configuracion',
    ruta: '/configuracion',
    icono: Settings,
    requiere: 'configuracion_auditoria.administrar',
  },
  // Personas: cuentas, y las áreas en su ventana. La Jefatura entra para asignar responsables (ADR-096).
  {
    clave: 'personas',
    ruta: '/administracion/personas',
    icono: Users,
    requiere: 'responsables.administrar',
  },
  {
    clave: 'correo',
    ruta: '/administracion/correo',
    icono: Mail,
    requiere: 'sistema.administrar',
  },
  {
    clave: 'almacenamiento',
    ruta: '/administracion/almacenamiento',
    icono: HardDrive,
    requiere: 'sistema.administrar',
  },
  {
    clave: 'respaldos',
    ruta: '/administracion/respaldos',
    icono: DatabaseBackup,
    requiere: 'sistema.administrar',
  },
  {
    clave: 'autenticacion',
    ruta: '/administracion/autenticacion',
    icono: ShieldCheck,
    requiere: 'sistema.administrar',
  },
  {
    clave: 'reglasAlerta',
    ruta: '/administracion/reglas-alerta',
    icono: Bell,
    requiere: 'sistema.administrar',
  },
  {
    clave: 'bitacora',
    ruta: '/administracion/bitacora',
    icono: ScrollText,
    requiere: 'bitacora_sistema.ver',
  },
  {
    clave: 'sistema',
    ruta: '/administracion/sistema',
    icono: Server,
    requiere: 'sistema.administrar',
  },
];

/** Las opciones del menú que corresponden a los permisos de la persona. */
export function elementosVisibles(permisos: readonly string[]): ElementoNavegacion[] {
  const tiene = (permiso: Permiso): boolean => permisos.includes(permiso);
  return ELEMENTOS_NAVEGACION.filter(
    (elemento) =>
      tiene(elemento.requiere) && !(elemento.ocultarSiTiene && tiene(elemento.ocultarSiTiene)),
  );
}

/**
 * Página de inicio de cada rol base: a donde llega cada persona al ingresar. Si la página no le corresponde
 * por sus permisos (o el rol no está en la lista, como un rol propio de la cooperativa), se usa la primera
 * opción del menú.
 */
export const PAGINA_INICIAL_POR_ROL: Readonly<Record<string, string>> = {
  administrador: '/administracion/sistema',
  auditor: '/dashboard',
  jefatura_auditoria: '/dashboard',
  auditado: '/mi-panel',
  gerencia: '/dashboard',
  organo_aprobador: '/informes',
};

/** Primera pantalla a la que se lleva a la persona tras ingresar. */
export function rutaInicial(permisos: readonly string[], rol?: string): string {
  const visibles = elementosVisibles(permisos);
  const preferida = rol === undefined ? undefined : PAGINA_INICIAL_POR_ROL[rol];
  if (preferida !== undefined && visibles.some((elemento) => elemento.ruta === preferida)) {
    return preferida;
  }
  return visibles[0]?.ruta ?? '/sin-acceso';
}
