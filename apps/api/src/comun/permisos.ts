import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { tienePermiso, type Permiso } from '@sigaud/shared';
import './actor.js';
import { ErrorNoAutenticado, ErrorProhibido } from './errores.js';

const CLAVE_PERMISOS = 'sigaud:permisos';
const CLAVE_PUBLICO = 'sigaud:publico';

/** Exige que la persona tenga **todos** los permisos indicados (02 §2). */
export const RequierePermiso = (...permisos: Permiso[]) => SetMetadata(CLAVE_PERMISOS, permisos);

/** Marca una ruta como pública: no pide sesión (por ejemplo, `/salud`). */
export const Publico = () => SetMetadata(CLAVE_PUBLICO, true);

/**
 * Primera capa de autorización (07 §3.4): ¿el rol tiene el permiso? Es **segura por defecto**:
 * una ruta sin `@RequierePermiso` ni `@Publico` se rechaza, para que ninguna quede abierta por
 * olvido. La segunda capa (dueño, nivel, segregación) la aplica el caso de uso.
 */
@Injectable()
export class GuardiaPermisos implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    const objetivos = [contexto.getHandler(), contexto.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(CLAVE_PUBLICO, objetivos)) {
      return true;
    }

    const actor = contexto.switchToHttp().getRequest<FastifyRequest>().actor;
    if (!actor) throw new ErrorNoAutenticado();

    const requeridos = this.reflector.getAllAndOverride<Permiso[] | undefined>(
      CLAVE_PERMISOS,
      objetivos,
    );
    if (!requeridos || requeridos.length === 0) {
      throw new ErrorProhibido('PROHIBIDO', 'La ruta no declara el permiso que requiere');
    }
    const faltantes = requeridos.filter((permiso) => !tienePermiso(actor.rolBase, permiso));
    if (faltantes.length > 0) {
      throw new ErrorProhibido('PROHIBIDO', 'El rol no tiene el permiso requerido', { faltantes });
    }
    return true;
  }
}
