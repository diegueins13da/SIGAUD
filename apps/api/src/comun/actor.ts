import type { ClaveRolBase } from '@sigaud/shared';

/**
 * Persona que ejecuta una acción. Lo completa el módulo de autenticación a partir de la sesión; los
 * casos de uso y los repositorios lo reciben para autorizar y filtrar por alcance.
 */
export interface Actor {
  readonly usuarioId: string;
  readonly nombreCompleto: string;
  /** Clave del rol asignado: una base o `personalizado_<n>`. */
  readonly claveRol: string;
  /** Rol base del que hereda los permisos (igual a `claveRol` en los roles base). */
  readonly rolBase: ClaveRolBase;
  /** Jefatura de Auditoría que también es auditora (ADR-085): suma los permisos del rol Auditor. */
  readonly auditorAdicional?: boolean;
  readonly ip?: string;
}

/** Sesión de la petición en curso, ya validada contra la base de datos. */
export interface SesionSolicitud {
  /** Identificador interno (el SHA-256 del token de la cookie). */
  readonly id: string;
  /** `parcial` mientras falta el código del doble factor. */
  readonly estado: 'activa' | 'parcial';
  readonly tokenCsrf: string;
  readonly reautenticadaEn: Date | null;
  readonly usuario: {
    readonly id: string;
    readonly nombreUsuario: string;
    readonly nombreCompleto: string;
    readonly correo: string | null;
  };
  readonly claveRol: string;
  readonly nombreRol: string;
  readonly rolBase: ClaveRolBase;
  readonly auditorAdicional: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Persona autenticada con una sesión completa; ausente en rutas públicas y con sesión parcial. */
    actor?: Actor;
    /** Sesión válida (activa o parcial); ausente si no hay cookie o ya no sirve. */
    sesion?: SesionSolicitud;
  }
}
