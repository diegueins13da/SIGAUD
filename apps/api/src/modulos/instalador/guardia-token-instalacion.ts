import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { ErrorAplicacion } from '../../comun/errores.js';
import { LimitadorPeticiones } from '../../comun/limitador-peticiones.js';
import { TokenInstalacionServicio } from './token-instalacion.servicio.js';

export const CABECERA_TOKEN_INSTALACION = 'x-token-instalacion';
const CLAVE_SIN_TOKEN_INSTALACION = 'sigaud:sin_token_instalacion';

/** Marca una ruta del asistente que se puede consultar sin el token (solo informa si está bloqueado). */
export const SinTokenInstalacion = () => SetMetadata(CLAVE_SIN_TOKEN_INSTALACION, true);

/** Peticiones por minuto y dirección: con un token de 80 bits adivinarlo no es viable a este ritmo. */
const MAXIMO_PETICIONES_POR_MINUTO = 60;

/**
 * Protege todo el asistente (08 §8): se exige el token de instalación en cada petición, esté la
 * persona donde esté, y nada funciona si la instalación ya terminó (`instalacion.bloqueo`).
 */
@Injectable()
export class GuardiaTokenInstalacion implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly token: TokenInstalacionServicio,
    private readonly limitador: LimitadorPeticiones,
  ) {}

  canActivate(contexto: ExecutionContext): boolean {
    const solicitud = contexto.switchToHttp().getRequest<FastifyRequest>();
    const limite = this.limitador.consumir(
      `instalacion:${solicitud.ip}`,
      MAXIMO_PETICIONES_POR_MINUTO,
      60,
    );
    if (!limite.permitido) {
      throw new ErrorAplicacion('LIMITE_EXCEDIDO', 'Demasiadas peticiones', {
        reintentarEnSegundos: limite.reintentarEnSegundos,
      });
    }

    const sinToken = this.reflector.getAllAndOverride<boolean | undefined>(
      CLAVE_SIN_TOKEN_INSTALACION,
      [contexto.getHandler(), contexto.getClass()],
    );
    if (sinToken) return true;

    if (this.token.estaBloqueado()) {
      throw new ErrorAplicacion('INSTALACION_BLOQUEADA', 'La instalación ya se completó');
    }
    // La clave de la cabecera es una constante del propio código.
    // eslint-disable-next-line security/detect-object-injection
    const recibido = solicitud.headers[CABECERA_TOKEN_INSTALACION];
    if (typeof recibido !== 'string' || !this.token.verificar(recibido)) {
      throw new ErrorAplicacion(
        'TOKEN_INSTALACION_INVALIDO',
        'Falta el token de instalación o no es válido',
      );
    }
    return true;
  }
}
