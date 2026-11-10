/* eslint-disable security/detect-object-injection -- el nombre de la cookie es una constante */
import fastifyCookie from '@fastify/cookie';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Logger } from 'pino';
import type { Actor } from '../../comun/actor.js';
import { NOMBRE_COOKIE_SESION, SesionesServicio } from './sesiones.servicio.js';

/**
 * Conecta la sesión con cada petición: lee la cookie, valida la sesión y deja en la petición
 * `sesion` (activa o parcial) y, si es completa, `actor`. Una cookie inválida o vencida se borra.
 * Nunca lanza errores: sin sesión válida, la petición sigue como anónima y las guardias deciden.
 */
export async function instalarAutenticacion(
  aplicacion: NestFastifyApplication,
  registro: Logger,
): Promise<void> {
  await aplicacion.register(fastifyCookie);
  const sesiones = aplicacion.get(SesionesServicio);

  aplicacion
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (solicitud, respuesta) => {
      const token = solicitud.cookies[NOMBRE_COOKIE_SESION];
      if (!token) return;
      try {
        const sesion = await sesiones.resolver(token);
        if (!sesion) {
          void respuesta.clearCookie(NOMBRE_COOKIE_SESION, { path: '/' });
          return;
        }
        solicitud.sesion = sesion;
        if (sesion.estado === 'activa') {
          const actor: Actor = {
            usuarioId: sesion.usuario.id,
            nombreCompleto: sesion.usuario.nombreCompleto,
            claveRol: sesion.claveRol,
            rolBase: sesion.rolBase,
            ip: solicitud.ip,
          };
          solicitud.actor = actor;
        }
      } catch (error) {
        registro.error({ error }, 'No se pudo validar la sesión');
      }
    });
}
