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
});
