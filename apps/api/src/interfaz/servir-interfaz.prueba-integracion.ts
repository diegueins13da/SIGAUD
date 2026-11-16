import 'reflect-metadata';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolverConfiguracion } from '../configuracion/configuracion.js';
import { crearAplicacion } from '../crear-aplicacion.js';
import { esRutaQueNoEsDeLaInterfaz, localizarDirectorioInterfaz } from './servir-interfaz.js';

/* eslint-disable security/detect-non-literal-fs-filename -- la prueba trabaja con carpetas temporales propias */

describe('rutas que no son de la interfaz', () => {
  it.each(['/api', '/api/v1/hallazgos', '/instalacion/estado', '/assets/falta.js', '/logo.png'])(
    '%s no devuelve la pantalla de la interfaz',
    (ruta) => {
      expect(esRutaQueNoEsDeLaInterfaz(ruta)).toBe(true);
    },
  );

  it.each(['/', '/hallazgos', '/administracion/usuarios', '/instalacion', '/ingreso'])(
    '%s la resuelve el enrutador de React',
    (ruta) => {
      expect(esRutaQueNoEsDeLaInterfaz(ruta)).toBe(false);
    },
  );
});

describe('interfaz entregada por el servicio', () => {
  const directorioDatos = mkdtempSync(path.join(tmpdir(), 'sigaud-datos-'));
  const directorioInterfaz = mkdtempSync(path.join(tmpdir(), 'sigaud-interfaz-'));
  let aplicacion: NestFastifyApplication;

  beforeAll(async () => {
    mkdirSync(path.join(directorioInterfaz, 'assets'));
    writeFileSync(
      path.join(directorioInterfaz, 'index.html'),
      '<!doctype html><title>SIGAUD</title>',
    );
    writeFileSync(path.join(directorioInterfaz, 'assets', 'principal-abc123.js'), 'console.log(1)');
    // Se inicia en modo instalación (sin base de datos): así la prueba no necesita PostgreSQL.
    const configuracion = resolverConfiguracion(
      {
        SIGAUD_DIRECTORIO_INTERFAZ: directorioInterfaz,
        SIGAUD_URL_PUBLICA: 'https://auditoria.coac.test',
      },
      undefined,
      directorioDatos,
    );
    aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }));
    await aplicacion.init();
    await aplicacion.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await aplicacion.close();
    rmSync(directorioDatos, { recursive: true, force: true });
    rmSync(directorioInterfaz, { recursive: true, force: true });
  });

  it('localiza la carpeta configurada solo si tiene index.html', () => {
    expect(localizarDirectorioInterfaz(directorioInterfaz)).toBe(directorioInterfaz);
    expect(localizarDirectorioInterfaz(path.join(directorioInterfaz, 'assets'))).not.toBe(
      path.join(directorioInterfaz, 'assets'),
    );
  });

  it('la raíz y las pantallas de la interfaz devuelven index.html sin caché', async () => {
    for (const url of ['/', '/hallazgos', '/administracion/usuarios', '/instalacion', '/ingreso']) {
      const respuesta = await aplicacion.inject({ method: 'GET', url });
      expect(respuesta.statusCode, url).toBe(200);
      expect(respuesta.body, url).toContain('<title>SIGAUD</title>');
      expect(respuesta.headers['cache-control'], url).toBe('no-cache');
    }
  });

  it('los archivos de assets se guardan un año en la caché', async () => {
    const respuesta = await aplicacion.inject({
      method: 'GET',
      url: '/assets/principal-abc123.js',
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('un archivo inexistente es 404 en JSON, no la pantalla de la interfaz', async () => {
    const respuesta = await aplicacion.inject({ method: 'GET', url: '/assets/falta.js' });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toMatchObject({ error: { codigo: 'NO_ENCONTRADO' } });
  });

  it('una subruta desconocida de /instalacion es 404 de la API', async () => {
    const respuesta = await aplicacion.inject({ method: 'GET', url: '/instalacion/no-existe' });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toMatchObject({ error: { codigo: 'NO_ENCONTRADO' } });
  });

  it('mientras no esté instalado, la API responde 503 y la interfaz y /salud siguen disponibles', async () => {
    const api = await aplicacion.inject({ method: 'GET', url: '/api/v1/hallazgos' });
    expect(api.statusCode).toBe(503);
    expect(api.json()).toMatchObject({ error: { codigo: 'NO_INSTALADO' } });
    expect((await aplicacion.inject({ method: 'GET', url: '/salud' })).statusCode).toBe(200);
  });

  it('toda respuesta lleva las cabeceras de protección web (08 §6)', async () => {
    for (const url of ['/', '/salud', '/api/v1/hallazgos', '/assets/principal-abc123.js']) {
      const { headers } = await aplicacion.inject({ method: 'GET', url });
      expect(headers['content-security-policy'], url).toBe(
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      );
      expect(headers['x-content-type-options'], url).toBe('nosniff');
      expect(headers['x-frame-options'], url).toBe('DENY');
      expect(headers['referrer-policy'], url).toBe('same-origin');
      expect(headers['permissions-policy'], url).toContain('camera=()');
      expect(headers['strict-transport-security'], url).toBe('max-age=31536000');
    }
  });

  it('las respuestas de la API no se guardan en cachés (SEC-08); la interfaz estática sí puede', async () => {
    const api = await aplicacion.inject({ method: 'GET', url: '/api/v1/hallazgos' });
    expect(api.headers['cache-control']).toBe('no-store');
    const interfaz = await aplicacion.inject({ method: 'GET', url: '/assets/principal-abc123.js' });
    expect(interfaz.headers['cache-control']).not.toBe('no-store');
  });
});

describe('cabeceras con dirección pública HTTP', () => {
  it('no envía HSTS cuando la dirección pública no es HTTPS', async () => {
    const directorioDatos = mkdtempSync(path.join(tmpdir(), 'sigaud-datos-'));
    const configuracion = resolverConfiguracion(
      { SIGAUD_URL_PUBLICA: 'http://servidor-interno:3000' },
      undefined,
      directorioDatos,
    );
    const aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }));
    try {
      await aplicacion.init();
      await aplicacion.getHttpAdapter().getInstance().ready();
      const { headers } = await aplicacion.inject({ method: 'GET', url: '/salud' });
      expect(headers['strict-transport-security']).toBeUndefined();
      expect(headers['x-content-type-options']).toBe('nosniff');
    } finally {
      await aplicacion.close();
      rmSync(directorioDatos, { recursive: true, force: true });
    }
  });
});
