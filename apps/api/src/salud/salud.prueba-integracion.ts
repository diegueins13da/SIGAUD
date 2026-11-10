import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { esquemaRespuestaSalud } from '@sigaud/shared';
import { resolverConfiguracion } from '../configuracion/configuracion.js';
import { crearAplicacion } from '../crear-aplicacion.js';

let aplicacion: NestFastifyApplication | undefined;

async function iniciarAplicacion(
  entorno: Record<string, string> = {},
): Promise<NestFastifyApplication> {
  const configuracion = resolverConfiguracion(entorno, undefined, '/tmp');
  aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }));
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();
  return aplicacion;
}

afterEach(async () => {
  await aplicacion?.close();
  aplicacion = undefined;
});

describe('GET /salud', () => {
  it('responde 200 con el esquema compartido y el modo instalación sin base de datos', async () => {
    const app = await iniciarAplicacion();
    const respuesta = await app.inject({ method: 'GET', url: '/salud' });
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = esquemaRespuestaSalud.parse(respuesta.json());
    expect(cuerpo).toMatchObject({ estado: 'ok', modo: 'instalacion' });
  });

  it('devuelve un identificador de petición y respeta uno válido recibido', async () => {
    const app = await iniciarAplicacion();
    const generado = await app.inject({ method: 'GET', url: '/salud' });
    expect(generado.headers['x-request-id']).toBeTruthy();
    const reutilizado = await app.inject({
      method: 'GET',
      url: '/salud',
      headers: { 'x-request-id': 'peticion-12345678' },
    });
    expect(reutilizado.headers['x-request-id']).toBe('peticion-12345678');
  });

  it('descarta un identificador de petición con forma insegura', async () => {
    const app = await iniciarAplicacion();
    const respuesta = await app.inject({
      method: 'GET',
      url: '/salud',
      headers: { 'x-request-id': 'corto' },
    });
    expect(respuesta.headers['x-request-id']).not.toBe('corto');
  });

  it('no expone /salud bajo el prefijo de la API', async () => {
    const app = await iniciarAplicacion();
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });
    expect(respuesta.statusCode).toBe(404);
  });
});
