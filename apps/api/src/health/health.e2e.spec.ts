import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@sigaud/shared';
import { createApp } from '../app.factory.js';
import { resolveConfig } from '../config/config.js';

let app: NestFastifyApplication | undefined;

async function start(env: Record<string, string> = {}): Promise<NestFastifyApplication> {
  app = await createApp(resolveConfig(env, undefined, '/tmp'), pino({ level: 'silent' }));
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('GET /health', () => {
  it('responde 200 con el esquema compartido y modo instalación sin base de datos', async () => {
    const a = await start();
    const res = await a.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = healthResponseSchema.parse(res.json());
    expect(body).toMatchObject({ status: 'ok', mode: 'install' });
  });

  it('devuelve un identificador de petición y respeta uno válido recibido', async () => {
    const a = await start();
    const generated = await a.inject({ method: 'GET', url: '/health' });
    expect(generated.headers['x-request-id']).toBeTruthy();
    const echoed = await a.inject({
      method: 'GET',
      url: '/health',
      headers: { 'x-request-id': 'req-12345678' },
    });
    expect(echoed.headers['x-request-id']).toBe('req-12345678');
  });

  it('no expone /health bajo el prefijo de la API', async () => {
    const a = await start();
    const res = await a.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(404);
  });
});
