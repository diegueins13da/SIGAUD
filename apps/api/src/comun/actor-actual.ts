import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import './actor.js';
import type { Actor } from './actor.js';
import { ErrorNoAutenticado } from './errores.js';

/**
 * Entrega al controlador la persona que hace la petición. La guardia de permisos ya exigió una
 * sesión completa, por lo que la ausencia del actor solo ocurre si una ruta olvidó declararlo.
 */
export const ActorActual = createParamDecorator(
  (_datos: unknown, contexto: ExecutionContext): Actor => {
    const actor = contexto.switchToHttp().getRequest<FastifyRequest>().actor;
    if (!actor) throw new ErrorNoAutenticado();
    return actor;
  },
);
