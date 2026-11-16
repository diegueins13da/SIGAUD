import type { Permiso } from '@sigaud/shared';
import {
  BarChart3,
  Building2,
  CalendarClock,
  ClipboardList,
  FileText,
  HardDrive,
  Inbox,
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
  { clave: 'porAprobar', ruta: '/por-aprobar', icono: Inbox, requiere: 'tablero.ver' },
  { clave: 'dashboard', ruta: '/dashboard', icono: LayoutDashboard, requiere: 'tablero.ver' },
  { clave: 'paar', ruta: '/paar', icono: ClipboardList, requiere: 'plan.ver' },
  // Gerencia y el órgano aprobador reciben los informes en "Por aprobar" (acuse); el menú "Informes" es de quien los elabora.
  { clave: 'informes', ruta: '/informes', icono: FileText, requiere: 'informe.crear' },
  {
    clave: 'hallazgos',
    ruta: '/hallazgos',
    icono: ListChecks,
    requiere: 'hallazgo.ver',
    ocultarSiTiene: 'avance.actualizar',
  },
  {
    clave: 'misPendientes',
    ruta: '/mis-pendientes',
    icono: CalendarClock,
    requiere: 'avance.actualizar',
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
    requiere: 'tablero.ver',
    proximamente: true,
  },
  {
    clave: 'configuracion',
    ruta: '/configuracion',
    icono: Settings,
    requiere: 'configuracion_auditoria.administrar',
  },
  {
    clave: 'cargos',
    ruta: '/administracion/cargos',
    icono: Building2,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'usuarios',
    ruta: '/administracion/usuarios',
    icono: Users,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'correo',
    ruta: '/administracion/correo',
    icono: Mail,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'almacenamiento',
    ruta: '/administracion/almacenamiento',
    icono: HardDrive,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'autenticacion',
    ruta: '/administracion/autenticacion',
    icono: ShieldCheck,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'reglasAlerta',
    ruta: '/administracion/reglas-alerta',
    icono: Bell,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'bitacora',
    ruta: '/administracion/bitacora',
    icono: ScrollText,
    requiere: 'sistema.administrar',
    proximamente: true,
  },
  {
    clave: 'sistema',
    ruta: '/administracion/sistema',
    icono: Server,
    requiere: 'sistema.administrar',
    proximamente: true,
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

/** Primera pantalla a la que se lleva a la persona tras ingresar. */
export function rutaInicial(permisos: readonly string[]): string {
  return elementosVisibles(permisos)[0]?.ruta ?? '/sin-acceso';
}
