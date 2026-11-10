import type { ClaveRolBase } from '@sigaud/shared';

/**
 * Persona que ejecuta una acción. Lo completa el módulo de autenticación (T-202 a T-204) a partir
 * de la sesión; los casos de uso y los repositorios lo reciben para autorizar y filtrar por alcance.
 */
export interface Actor {
  readonly usuarioId: string;
  readonly nombreCompleto: string;
  /** Clave del rol asignado: una base o `personalizado_<n>`. */
  readonly claveRol: string;
  /** Rol base del que hereda los permisos (igual a `claveRol` en los roles base). */
  readonly rolBase: ClaveRolBase;
  readonly ip?: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Persona autenticada; ausente en las rutas públicas y antes de iniciar sesión. */
    actor?: Actor;
  }
}
