import { describe, expect, it } from 'vitest';
import { resolverConfiguracion } from './configuracion.js';

describe('resolverConfiguracion', () => {
  it('usa valores por defecto y el modo instalación cuando no hay base de datos', () => {
    const configuracion = resolverConfiguracion({}, undefined, '/datos');
    expect(configuracion).toMatchObject({
      modo: 'instalacion',
      puerto: 3000,
      anfitrion: '127.0.0.1',
      nivelRegistro: 'info',
      zonaHoraria: 'America/Guayaquil',
      urlBaseDatos: undefined,
    });
  });

  it('pasa al modo normal cuando el archivo trae la URL de la base de datos', () => {
    const configuracion = resolverConfiguracion(
      {},
      { baseDatos: { url: 'postgres://servidor/sigaud' }, puerto: 8443 },
      '/datos',
    );
    expect(configuracion.modo).toBe('normal');
    expect(configuracion.puerto).toBe(8443);
  });

  it('las variables SIGAUD_* tienen prioridad sobre el archivo', () => {
    const configuracion = resolverConfiguracion(
      {
        SIGAUD_PUERTO: '9000',
        SIGAUD_URL_BASE_DATOS: 'postgres://entorno',
        SIGAUD_NIVEL_REGISTRO: 'debug',
      },
      { puerto: 8443, baseDatos: { url: 'postgres://archivo' }, nivelRegistro: 'warn' },
      '/datos',
    );
    expect(configuracion).toMatchObject({
      puerto: 9000,
      urlBaseDatos: 'postgres://entorno',
      nivelRegistro: 'debug',
    });
  });

  it('rechaza un puerto inválido', () => {
    expect(() => resolverConfiguracion({ SIGAUD_PUERTO: '70000' }, undefined, '/d')).toThrow();
    expect(() => resolverConfiguracion({ SIGAUD_PUERTO: 'abc' }, undefined, '/d')).toThrow();
  });

  it('rechaza un archivo con campos inválidos', () => {
    expect(() => resolverConfiguracion({}, { puerto: 'x' }, '/d')).toThrow();
  });

  it('exige que la clave maestra mida 32 bytes y la decodifica', () => {
    const valida = Buffer.alloc(32, 7).toString('base64');
    expect(
      resolverConfiguracion({ SIGAUD_CLAVE_MAESTRA: valida }, undefined, '/d').claveMaestra,
    ).toEqual(Buffer.alloc(32, 7));
    expect(() =>
      resolverConfiguracion(
        { SIGAUD_CLAVE_MAESTRA: Buffer.alloc(16).toString('base64') },
        undefined,
        '/d',
      ),
    ).toThrow(/32 bytes/);
  });

  it('acepta el origen de la dirección pública y los orígenes adicionales sin barra final', () => {
    const configuracion = resolverConfiguracion(
      {
        SIGAUD_URL_PUBLICA: 'https://auditoria.coac.test/',
        SIGAUD_ORIGENES_PERMITIDOS: 'http://localhost:5173, https://otro.coac.test',
      },
      undefined,
      '/d',
    );
    expect(configuracion.urlPublica).toBe('https://auditoria.coac.test');
    expect(configuracion.origenesPermitidos).toEqual([
      'https://auditoria.coac.test',
      'http://localhost:5173',
      'https://otro.coac.test',
    ]);
  });

  it('marca las cookies como seguras salvo que se desactive explícitamente', () => {
    expect(resolverConfiguracion({}, undefined, '/d').cookiesSeguras).toBe(true);
    expect(
      resolverConfiguracion({ SIGAUD_COOKIES_SEGURAS: 'no' }, undefined, '/d').cookiesSeguras,
    ).toBe(false);
  });
});

describe('confianza en el proxy inverso (SEC-02)', () => {
  it('por defecto no se confía en X-Forwarded-For', () => {
    expect(resolverConfiguracion({}, undefined, '/d').confiarEnProxy).toBe(false);
  });

  it('se activa con la variable de entorno o con el archivo, y el entorno manda', () => {
    expect(
      resolverConfiguracion({ SIGAUD_CONFIAR_EN_PROXY: 'si' }, undefined, '/d').confiarEnProxy,
    ).toBe(true);
    expect(resolverConfiguracion({}, { confiarEnProxy: true }, '/d').confiarEnProxy).toBe(true);
    expect(
      resolverConfiguracion({ SIGAUD_CONFIAR_EN_PROXY: 'no' }, { confiarEnProxy: true }, '/d')
        .confiarEnProxy,
    ).toBe(false);
  });
});
