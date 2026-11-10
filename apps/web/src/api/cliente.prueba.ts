import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorApi, instalarServidorFalso, reiniciarEntorno } from '../soporte-pruebas/entorno';
import { ErrorApi, establecerTokenCsrf, registrarAlExpirarSesion, solicitar } from './cliente';

afterEach(reiniciarEntorno);

describe('solicitar', () => {
  it('devuelve el contenido de `datos`', async () => {
    instalarServidorFalso({ 'GET /api/v1/prueba': { cuerpo: { datos: { valor: 7 } } } });
    await expect(solicitar<{ valor: number }>('GET', '/api/v1/prueba')).resolves.toEqual({
      valor: 7,
    });
  });

  it('guarda el token CSRF que recibe y lo envía solo en las peticiones que cambian datos', async () => {
    const { llamadas } = instalarServidorFalso({
      'POST /api/v1/ingreso': { cuerpo: { datos: { tokenCsrf: 'abc123' } } },
      'POST /api/v1/accion': { cuerpo: { datos: {} } },
      'GET /api/v1/lectura': { cuerpo: { datos: {} } },
    });
    await solicitar('POST', '/api/v1/ingreso', { cuerpo: {} });
    await solicitar('POST', '/api/v1/accion', { cuerpo: { a: 1 } });
    await solicitar('GET', '/api/v1/lectura');
    expect(llamadas[0]?.cabeceras['X-CSRF-Token']).toBeUndefined();
    expect(llamadas[1]?.cabeceras['X-CSRF-Token']).toBe('abc123');
    expect(llamadas[2]?.cabeceras['X-CSRF-Token']).toBeUndefined();
  });

  it('envía el cuerpo como JSON', async () => {
    const { llamadas } = instalarServidorFalso({ 'POST /api/v1/x': { cuerpo: { datos: {} } } });
    await solicitar('POST', '/api/v1/x', { cuerpo: { nombre: 'Ana' } });
    expect(llamadas[0]?.cuerpo).toEqual({ nombre: 'Ana' });
    expect(llamadas[0]?.cabeceras['Content-Type']).toBe('application/json');
  });

  it('acepta una respuesta 204 sin contenido', async () => {
    instalarServidorFalso({ 'POST /api/v1/salida': { estado: 204 } });
    await expect(solicitar('POST', '/api/v1/salida')).resolves.toBeUndefined();
  });

  it('convierte un error de la API en ErrorApi con su código y sus campos', async () => {
    instalarServidorFalso({
      'POST /api/v1/x': {
        estado: 400,
        cuerpo: {
          error: {
            codigo: 'ERROR_VALIDACION',
            mensaje: 'mal',
            campos: { correo: 'FORMATO_INVALIDO' },
          },
        },
      },
    });
    const fallo = await solicitar('POST', '/api/v1/x', { cuerpo: {} }).catch((e: unknown) => e);
    expect(fallo).toBeInstanceOf(ErrorApi);
    expect(fallo).toMatchObject({
      codigo: 'ERROR_VALIDACION',
      estado: 400,
      campos: { correo: 'FORMATO_INVALIDO' },
    });
  });

  it('usa el código SIN_CONEXION si el servidor no responde', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(solicitar('GET', '/api/v1/x')).rejects.toMatchObject({
      codigo: 'SIN_CONEXION',
      estado: 0,
    });
  });

  it('avisa que la sesión terminó cuando una petición recibe NO_AUTENTICADO', async () => {
    instalarServidorFalso({ 'GET /api/v1/hallazgos': errorApi(401, 'NO_AUTENTICADO') });
    const alExpirar = vi.fn();
    registrarAlExpirarSesion(alExpirar);
    await expect(solicitar('GET', '/api/v1/hallazgos')).rejects.toMatchObject({
      codigo: 'NO_AUTENTICADO',
    });
    expect(alExpirar).toHaveBeenCalledOnce();
  });

  it('no avisa de expiración en las rutas de ingreso', async () => {
    instalarServidorFalso({ 'GET /api/v1/autenticacion/sesion': errorApi(401, 'NO_AUTENTICADO') });
    const alExpirar = vi.fn();
    registrarAlExpirarSesion(alExpirar);
    await expect(
      solicitar('GET', '/api/v1/autenticacion/sesion', { sinAvisoDeExpiracion: true }),
    ).rejects.toBeInstanceOf(ErrorApi);
    expect(alExpirar).not.toHaveBeenCalled();
  });

  it('deja de enviar el token al borrarlo', async () => {
    const { llamadas } = instalarServidorFalso({ 'POST /api/v1/x': { cuerpo: { datos: {} } } });
    establecerTokenCsrf('viejo');
    establecerTokenCsrf(undefined);
    await solicitar('POST', '/api/v1/x', { cuerpo: {} });
    expect(llamadas[0]?.cabeceras['X-CSRF-Token']).toBeUndefined();
  });
});
