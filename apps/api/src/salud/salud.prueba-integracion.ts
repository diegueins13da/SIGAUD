import 'reflect-metadata';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { esquemaRespuestaSalud } from '@sigaud/shared';
import { resolverConfiguracion } from '../configuracion/configuracion.js';
import { crearAplicacion } from '../crear-aplicacion.js';

let aplicacion: NestFastifyApplication | undefined;
// El modo instalación escribe el token de instalación en la carpeta de datos: cada prueba usa una temporal.
const directoriosTemporales: string[] = [];

function directorioTemporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'sigaud-salud-'));
  directoriosTemporales.push(directorio);
  return directorio;
}

async function iniciarAplicacion(
  entorno: Record<string, string> = {},
): Promise<NestFastifyApplication> {
  const configuracion = resolverConfiguracion(entorno, undefined, directorioTemporal());
  aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }));
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();
  return aplicacion;
}

afterEach(async () => {
  await aplicacion?.close();
  aplicacion = undefined;
  for (const directorio of directoriosTemporales.splice(0)) {
    rmSync(directorio, { recursive: true, force: true });
  }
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

  it('no expone /salud bajo el prefijo de la API (en modo instalación todo lo demás es NO_INSTALADO)', async () => {
    const app = await iniciarAplicacion();
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });
    expect(respuesta.statusCode).toBe(503);
    expect(respuesta.json()).toMatchObject({ error: { codigo: 'NO_INSTALADO' } });
  });
});
