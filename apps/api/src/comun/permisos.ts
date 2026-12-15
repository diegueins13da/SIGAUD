import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { permisosEfectivos, type Permiso } from '@sigaud/shared';
import { reautenticacionVigente } from '../dominio/sesion.js';
import './actor.js';
import { Reloj } from './reloj.js';
import { ErrorAplicacion, ErrorNoAutenticado, ErrorProhibido } from './errores.js';

const CLAVE_PERMISOS = 'sigaud:permisos';
const CLAVE_PUBLICO = 'sigaud:publico';
const CLAVE_SOLO_AUTENTICADO = 'sigaud:solo_autenticado';
const CLAVE_REAUTENTICACION = 'sigaud:reautenticacion';
const CLAVE_SIN_TOKEN_CSRF = 'sigaud:sin_token_csrf';

/** Exige que la persona tenga **todos** los permisos indicados (02 §2). */
export const RequierePermiso = (...permisos: Permiso[]) => SetMetadata(CLAVE_PERMISOS, permisos);

/** Marca una ruta como pública: no pide sesión (por ejemplo, `/salud` o el ingreso). */
export const Publico = () => SetMetadata(CLAVE_PUBLICO, true);

/** La ruta pide una sesión completa pero ningún permiso en particular (por ejemplo, ver la propia sesión). */
export const SoloAutenticado = () => SetMetadata(CLAVE_SOLO_AUTENTICADO, true);

/** Exige haber confirmado la identidad en los últimos 10 minutos (08 §3), además de los permisos. */
export const RequiereReautenticacion = () => SetMetadata(CLAVE_REAUTENTICACION, true);

/**
 * Exime a una ruta del token CSRF. Solo para las que se llaman sin sesión (ingreso y recuperación de
 * contraseña); la verificación del origen de la petición se mantiene siempre (08 §2).
 */
export const SinTokenCsrf = () => SetMetadata(CLAVE_SIN_TOKEN_CSRF, true);

/** Acceso que declara una ruta con los decoradores de este archivo. */
export interface AccesoDeRuta {
  readonly publico: boolean;
  readonly soloAutenticado: boolean;
  readonly permisos: readonly Permiso[];
  readonly reautenticacion: boolean;
}

/**
 * Lee el acceso que declara un método de controlador. La usa la matriz automática de pruebas
 * (CA-S.1) para comprobar, en **todas** las rutas, que cada rol obtiene lo que `permisos.ts` dice.
 */
export function leerAccesoDeRuta(
  reflector: Reflector,
  manejador: (...argumentos: never[]) => unknown,
  clase: abstract new (...argumentos: never[]) => unknown,
): AccesoDeRuta {
  const objetivos = [manejador, clase];
  return {
    publico: reflector.getAllAndOverride<boolean | undefined>(CLAVE_PUBLICO, objetivos) === true,
    soloAutenticado:
      reflector.getAllAndOverride<boolean | undefined>(CLAVE_SOLO_AUTENTICADO, objetivos) === true,
    permisos: reflector.getAllAndOverride<Permiso[] | undefined>(CLAVE_PERMISOS, objetivos) ?? [],
    reautenticacion:
      reflector.getAllAndOverride<boolean | undefined>(CLAVE_REAUTENTICACION, objetivos) === true,
  };
}

export function rutaSinTokenCsrf(reflector: Reflector, contexto: ExecutionContext): boolean {
  return (
    reflector.getAllAndOverride<boolean | undefined>(CLAVE_SIN_TOKEN_CSRF, [
      contexto.getHandler(),
      contexto.getClass(),
    ]) === true
  );
}

/**
 * Primera capa de autorización (07 §3.4): ¿hay una sesión completa y el rol tiene el permiso? Es
 * **segura por defecto**: una ruta sin `@RequierePermiso`, `@SoloAutenticado` ni `@Publico` se
 * rechaza, para que ninguna quede abierta por olvido. La segunda capa (dueño, nivel, segregación)
 * la aplica el caso de uso.
 */
@Injectable()
export class GuardiaPermisos implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly reloj: Reloj,
  ) {}

  canActivate(contexto: ExecutionContext): boolean {
    const objetivos = [contexto.getHandler(), contexto.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(CLAVE_PUBLICO, objetivos)) {
      return true;
    }

    const solicitud = contexto.switchToHttp().getRequest<FastifyRequest>();
    const actor = solicitud.actor;
    if (!actor) {
      if (solicitud.sesion?.estado === 'parcial') {
        // Quien tiene la cookie de la sesión parcial puede conocer su token CSRF: lo necesita para enviar el código
        // cuando llegó sin pasar por el formulario de ingreso (por ejemplo, desde Microsoft Entra ID).
        throw new ErrorAplicacion(
          'DOBLE_FACTOR_REQUERIDO',
          'Falta confirmar el código del doble factor',
          { tokenCsrf: solicitud.sesion.tokenCsrf },
        );
      }
      throw new ErrorNoAutenticado();
    }

    const requeridos = this.reflector.getAllAndOverride<Permiso[] | undefined>(
      CLAVE_PERMISOS,
      objetivos,
    );
    const soloAutenticado = this.reflector.getAllAndOverride<boolean | undefined>(
      CLAVE_SOLO_AUTENTICADO,
      objetivos,
    );
    if ((!requeridos || requeridos.length === 0) && !soloAutenticado) {
      throw new ErrorProhibido('PROHIBIDO', 'La ruta no declara el permiso que requiere');
    }
    const efectivos = permisosEfectivos(actor.rolBase, actor.auditorAdicional ?? false);
    const faltantes = (requeridos ?? []).filter((permiso) => !efectivos.has(permiso));
    if (faltantes.length > 0) {
      throw new ErrorProhibido('PROHIBIDO', 'El rol no tiene el permiso requerido', { faltantes });
    }

    if (
      this.reflector.getAllAndOverride<boolean | undefined>(CLAVE_REAUTENTICACION, objetivos) &&
      !reautenticacionVigente(solicitud.sesion?.reautenticadaEn ?? null, this.reloj.ahora())
    ) {
      throw new ErrorAplicacion(
        'REAUTENTICACION_REQUERIDA',
        'Confirme su identidad con la contraseña o el doble factor para continuar',
      );
    }
    return true;
  }
}
