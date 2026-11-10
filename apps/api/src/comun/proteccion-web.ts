/* eslint-disable security/detect-object-injection -- la clave es un valor interno del propio código */
import { timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import type { ConfiguracionAplicacion } from '../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../configuracion/token-configuracion.js';
import './actor.js';
import { ErrorAplicacion, ErrorProhibido } from './errores.js';
import { LimitadorPeticiones } from './limitador-peticiones.js';
import { rutaSinTokenCsrf } from './permisos.js';

/** Peticiones que no cambian datos y por eso no necesitan token CSRF (08 §2). */
const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CABECERA_TOKEN_CSRF = 'x-csrf-token';

/** Límite general de la API: 300 peticiones por minuto por sesión (08 §6). */
const MAXIMO_PETICIONES_API = 300;
const VENTANA_API_SEGUNDOS = 60;
const RUTAS_SIN_LIMITE = new Set(['/salud']);

function sonIguales(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
}

/**
 * Protección CSRF (08 §2): en toda petición que cambia datos se verifica el `Origin` (si el
 * navegador lo envía, debe ser uno de los permitidos) y, cuando hay sesión, que la cabecera
 * `X-CSRF-Token` coincida con el token de esa sesión.
 */
@Injectable()
export class GuardiaCsrf implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  canActivate(contexto: ExecutionContext): boolean {
    const solicitud = contexto.switchToHttp().getRequest<FastifyRequest>();
    if (METODOS_SEGUROS.has(solicitud.method)) return true;
    // En modo instalación aún no hay sesiones ni dirección pública definida: quien llama se
    // identifica con el token de instalación, que exige la guardia del asistente.
    if (this.configuracion.modo === 'instalacion') return true;

    const origen = solicitud.headers.origin;
    if (origen !== undefined && !this.configuracion.origenesPermitidos.includes(origen)) {
      throw new ErrorProhibido('CSRF_INVALIDO', 'El origen de la petición no está permitido');
    }

    if (solicitud.sesion && !rutaSinTokenCsrf(this.reflector, contexto)) {
      const recibido = solicitud.headers[CABECERA_TOKEN_CSRF];
      if (typeof recibido !== 'string' || !sonIguales(recibido, solicitud.sesion.tokenCsrf)) {
        throw new ErrorProhibido('CSRF_INVALIDO', 'Falta el token CSRF o no es válido');
      }
    }
    return true;
  }
}

/** Límite general de peticiones por sesión (o por dirección si no hay sesión). */
@Injectable()
export class GuardiaLimitePeticiones implements CanActivate {
  constructor(private readonly limitador: LimitadorPeticiones) {}

  canActivate(contexto: ExecutionContext): boolean {
    const solicitud = contexto.switchToHttp().getRequest<FastifyRequest>();
    if (RUTAS_SIN_LIMITE.has(solicitud.url)) return true;
    const clave = `api:${solicitud.sesion?.id ?? solicitud.ip}`;
    const resultado = this.limitador.consumir(clave, MAXIMO_PETICIONES_API, VENTANA_API_SEGUNDOS);
    if (!resultado.permitido) {
      throw new ErrorAplicacion('LIMITE_EXCEDIDO', 'Demasiadas peticiones', {
        reintentarEnSegundos: resultado.reintentarEnSegundos,
      });
    }
    return true;
  }
}
