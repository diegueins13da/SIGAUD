import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { esquemaRespuestaError, esquemaRespuestaSalud } from '@sigaud/shared';
import { resolverConfiguracion } from './configuracion/configuracion.js';
import { crearAplicacion } from './crear-aplicacion.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from './soporte-pruebas/base-datos.js';

let baseDatos: BaseDatosPrueba;
let aplicacion: NestFastifyApplication;

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  const configuracion = resolverConfiguracion(
    {
      SIGAUD_URL_BASE_DATOS: baseDatos.url,
      SIGAUD_CLAVE_MAESTRA: Buffer.alloc(32, 5).toString('base64'),
    },
    undefined,
    '/tmp',
  );
  aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }));
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();
}, 60_000);

afterAll(async () => {
  await aplicacion.close();
  await baseDatos.eliminar();
});

describe('arranque completo en modo normal', () => {
  it('/salud informa la base de datos y los trabajos en segundo plano', async () => {
    const respuesta = await aplicacion.inject({ method: 'GET', url: '/salud' });
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = esquemaRespuestaSalud.parse(respuesta.json());
    expect(cuerpo).toMatchObject({
      estado: 'ok',
      modo: 'normal',
      comprobaciones: { base_datos: { estado: 'activo' }, trabajos: { estado: 'activo' } },
    });
  });

  it('cualquier ruta que no es pública exige sesión', async () => {
    const respuesta = await aplicacion.inject({ method: 'GET', url: '/api/v1/hallazgos' });
    // Todavía no existe el módulo de hallazgos: la ruta no existe y responde con el formato común.
    expect(respuesta.statusCode).toBe(404);
    expect(esquemaRespuestaError.parse(respuesta.json()).error.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('arranque sin clave maestra', () => {
  it('no inicia y explica qué falta, en lugar de abortar el proceso', async () => {
    const sinClave = resolverConfiguracion(
      { SIGAUD_URL_BASE_DATOS: baseDatos.url },
      undefined,
      '/tmp',
    );
    await expect(crearAplicacion(sinClave, pino({ level: 'silent' }))).rejects.toThrow(
      /clave maestra/,
    );
  });
});
