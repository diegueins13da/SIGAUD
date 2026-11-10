import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Logger } from 'pino';
import { AplicacionModulo } from './aplicacion.modulo.js';
import { RegistroNest } from './comun/registro.js';
import type { ConfiguracionAplicacion } from './configuracion/configuracion.js';

/** Un identificador de petición recibido solo se respeta si tiene una forma segura. */
const PATRON_IDENTIFICADOR_PETICION = /^[\w-]{8,64}$/;

/** Construye la aplicación NestJS sobre Fastify. La usan el arranque real y las pruebas. */
export async function crearAplicacion(
  configuracion: ConfiguracionAplicacion,
  registro: Logger,
): Promise<NestFastifyApplication> {
  const adaptador = new FastifyAdapter({
    loggerInstance: registro,
    genReqId: (peticion: IncomingMessage) => {
      const recibido = peticion.headers['x-request-id'];
      return typeof recibido === 'string' && PATRON_IDENTIFICADOR_PETICION.test(recibido)
        ? recibido
        : randomUUID();
    },
  });
  const aplicacion = await NestFactory.create<NestFastifyApplication>(
    AplicacionModulo.registrar(configuracion),
    adaptador,
    { logger: new RegistroNest(registro) },
  );
  aplicacion.setGlobalPrefix('api/v1', { exclude: ['salud'] });
  aplicacion
    .getHttpAdapter()
    .getInstance()
    .addHook('onSend', (peticion, respuesta, _contenido, terminar) => {
      void respuesta.header('x-request-id', peticion.id);
      terminar();
    });
  return aplicacion;
}
