import fastifyMultipart from '@fastify/multipart';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Logger } from 'pino';
import { AplicacionModulo } from './aplicacion.modulo.js';
import { instalarCabecerasSeguridad } from './comun/cabeceras-seguridad.js';
import { RegistroNest } from './comun/registro.js';
import type { Reloj } from './comun/reloj.js';
import type { ConfiguracionAplicacion } from './configuracion/configuracion.js';
import { localizarDirectorioInterfaz, servirInterfaz } from './interfaz/servir-interfaz.js';
import { instalarAutenticacion } from './modulos/autenticacion/instalar-autenticacion.js';

/** Techo de seguridad de una subida (1 GiB); el máximo configurable por la cooperativa es menor. */
const LIMITE_ABSOLUTO_ARCHIVO = 1024 * 1024 * 1024;

/** Un identificador de petición recibido solo se respeta si tiene una forma segura. */
const PATRON_IDENTIFICADOR_PETICION = /^[\w-]{8,64}$/;

/** Construye la aplicación NestJS sobre Fastify. La usan el arranque real y las pruebas. */
export async function crearAplicacion(
  configuracion: ConfiguracionAplicacion,
  registro: Logger,
  reloj?: Reloj,
): Promise<NestFastifyApplication> {
  const adaptador = new FastifyAdapter({
    loggerInstance: registro,
    trustProxy: configuracion.confiarEnProxy,
    genReqId: (peticion: IncomingMessage) => {
      const recibido = peticion.headers['x-request-id'];
      return typeof recibido === 'string' && PATRON_IDENTIFICADOR_PETICION.test(recibido)
        ? recibido
        : randomUUID();
    },
  });
  const aplicacion = await NestFactory.create<NestFastifyApplication>(
    AplicacionModulo.registrar(configuracion, reloj),
    adaptador,
    // Sin abortar el proceso: un error al iniciar (por ejemplo, falta la clave maestra) se informa y se registra.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Nest declara las opciones como clase, pero solo las usa como un objeto de valores
    { logger: new RegistroNest(registro), abortOnError: false },
  );
  aplicacion.setGlobalPrefix('api/v1', { exclude: ['salud', 'instalacion', 'instalacion/*ruta'] });
  if (configuracion.urlBaseDatos) {
    await instalarAutenticacion(aplicacion, registro);
    // Subida de archivos en streaming. El tamaño permitido lo decide la configuración de almacenamiento
    // (03 §7); aquí solo hay un techo para que una petición no pueda agotar el disco.
    await aplicacion.register(fastifyMultipart, {
      throwFileSizeLimit: false,
      limits: { fileSize: LIMITE_ABSOLUTO_ARCHIVO, files: 20, fields: 20, parts: 60 },
    });
  }
  const servidor = aplicacion.getHttpAdapter().getInstance();
  servidor.addHook('onSend', (peticion, respuesta, _contenido, terminar) => {
    void respuesta.header('x-request-id', peticion.id);
    terminar();
  });
  instalarCabecerasSeguridad(servidor, configuracion.urlPublica.startsWith('https:'));
  if (configuracion.modo === 'instalacion') {
    // Mientras no se instale, la API responde 503; la interfaz y el asistente sí se entregan.
    servidor.addHook('onRequest', (peticion, respuesta, continuar) => {
      const ruta = peticion.url.split('?')[0] ?? '';
      if (ruta.startsWith('/api/')) {
        void respuesta.status(503).send({
          error: { codigo: 'NO_INSTALADO', mensaje: 'SIGAUD aún no está instalado' },
        });
        return;
      }
      continuar();
    });
  }
  const directorioInterfaz = localizarDirectorioInterfaz(configuracion.directorioInterfaz);
  if (directorioInterfaz) await servirInterfaz(aplicacion, directorioInterfaz);
  return aplicacion;
}
