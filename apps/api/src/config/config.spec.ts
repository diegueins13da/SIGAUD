import { describe, expect, it } from 'vitest';
import { resolveConfig } from './config.js';

describe('resolveConfig', () => {
  it('usa valores por defecto y modo instalación sin base de datos', () => {
    const cfg = resolveConfig({}, undefined, '/data');
    expect(cfg).toMatchObject({
      mode: 'install',
      port: 3000,
      host: '127.0.0.1',
      logLevel: 'info',
      timezone: 'America/Guayaquil',
      databaseUrl: undefined,
    });
  });

  it('pasa a modo normal cuando hay URL de base de datos en el archivo', () => {
    const cfg = resolveConfig({}, { database: { url: 'postgres://x' }, port: 8443 }, '/data');
    expect(cfg.mode).toBe('normal');
    expect(cfg.port).toBe(8443);
  });

  it('las variables SIGAUD_* tienen prioridad sobre el archivo', () => {
    const cfg = resolveConfig(
      { SIGAUD_PORT: '9000', SIGAUD_DATABASE_URL: 'postgres://env', SIGAUD_LOG_LEVEL: 'debug' },
      { port: 8443, database: { url: 'postgres://file' }, logLevel: 'warn' },
      '/data',
    );
    expect(cfg).toMatchObject({ port: 9000, databaseUrl: 'postgres://env', logLevel: 'debug' });
  });

  it('rechaza un puerto inválido', () => {
    expect(() => resolveConfig({ SIGAUD_PORT: '70000' }, undefined, '/d')).toThrow();
    expect(() => resolveConfig({ SIGAUD_PORT: 'abc' }, undefined, '/d')).toThrow();
  });

  it('rechaza un archivo con campos inválidos', () => {
    expect(() => resolveConfig({}, { port: 'x' }, '/d')).toThrow();
  });
});
