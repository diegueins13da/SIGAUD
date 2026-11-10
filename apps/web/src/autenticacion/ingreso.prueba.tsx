import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  errorApi,
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const INGRESO = 'POST /api/v1/autenticacion/ingreso';

async function escribirCredenciales(usuario: string, contrasena: string): Promise<void> {
  await userEvent.type(screen.getByLabelText('Usuario'), usuario);
  await userEvent.type(screen.getByLabelText('Contraseña'), contrasena);
  await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
}

describe('pantalla de ingreso', () => {
  it('sin sesión lleva a la pantalla de ingreso', async () => {
    instalarServidorFalso({ [SESION]: errorApi(401, 'NO_AUTENTICADO') });
    renderizarAplicacion('/hallazgos');
    expect(await screen.findByRole('heading', { name: 'Ingreso a SIGAUD' })).toBeInTheDocument();
  });

  it('pide los datos obligatorios antes de llamar a la API', async () => {
    const { llamadas } = instalarServidorFalso({ [SESION]: errorApi(401, 'NO_AUTENTICADO') });
    renderizarAplicacion('/ingreso');
    await userEvent.click(await screen.findByRole('button', { name: 'Ingresar' }));
    expect(await screen.findAllByText('Este dato es obligatorio.')).toHaveLength(2);
    expect(llamadas.some((llamada) => llamada.clave === INGRESO)).toBe(false);
  });

  it('muestra un mensaje en español cuando las credenciales no son correctas', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      [INGRESO]: errorApi(401, 'CREDENCIALES_INVALIDAS'),
    });
    renderizarAplicacion('/ingreso');
    await screen.findByLabelText('Usuario');
    await escribirCredenciales('pvega', 'mala');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El usuario o la contraseña no son correctos.',
    );
  });

  it('avisa que la cuenta está bloqueada', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      [INGRESO]: errorApi(423, 'CUENTA_BLOQUEADA'),
    });
    renderizarAplicacion('/ingreso');
    await screen.findByLabelText('Usuario');
    await escribirCredenciales('pvega', 'mala');
    expect(await screen.findByRole('alert')).toHaveTextContent('bloqueada temporalmente');
  });

  it('con credenciales correctas y sin doble factor entra a la aplicación', async () => {
    let ingreso = false;
    const { llamadas } = instalarServidorFalso({
      [SESION]: () =>
        ingreso
          ? respuestaSesion(sesionDe('auditado', 'Carolina Ríos'))
          : errorApi(401, 'NO_AUTENTICADO'),
      [INGRESO]: () => {
        ingreso = true;
        return {
          cuerpo: {
            datos: {
              requiereDobleFactor: false,
              requiereInscripcion: false,
              tokenCsrf: 'nuevo-token',
            },
          },
        };
      },
    });
    renderizarAplicacion('/ingreso');
    await screen.findByLabelText('Usuario');
    await escribirCredenciales('crios', 'demo');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mis pendientes' }),
    ).toBeInTheDocument();
    expect(llamadas.find((llamada) => llamada.clave === INGRESO)?.cuerpo).toEqual({
      nombreUsuario: 'crios',
      contrasena: 'demo',
    });
  });

  it('pide el código del doble factor, lo envía con el token CSRF y entra', async () => {
    let completa = false;
    const { llamadas } = instalarServidorFalso({
      [SESION]: () =>
        completa
          ? respuestaSesion(sesionDe('jefatura_auditoria'))
          : errorApi(401, 'NO_AUTENTICADO'),
      [INGRESO]: {
        cuerpo: {
          datos: {
            requiereDobleFactor: true,
            requiereInscripcion: false,
            tokenCsrf: 'token-parcial',
          },
        },
      },
      'POST /api/v1/autenticacion/doble-factor/verificar': () => {
        completa = true;
        return { cuerpo: { datos: { verificado: true, tokenCsrf: 'token-completo' } } };
      },
    });
    renderizarAplicacion('/ingreso');
    await screen.findByLabelText('Usuario');
    await escribirCredenciales('pvega', 'demo');

    expect(
      await screen.findByRole('heading', { name: 'Verificación en dos pasos' }),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Código'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Por aprobar' }),
    ).toBeInTheDocument();
    const verificacion = llamadas.find((llamada) =>
      llamada.clave.endsWith('doble-factor/verificar'),
    );
    expect(verificacion?.cuerpo).toEqual({ codigo: '123456' });
    expect(verificacion?.cabeceras['X-CSRF-Token']).toBe('token-parcial');
  });

  it('un código incorrecto muestra el error y deja reintentar', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'DOBLE_FACTOR_REQUERIDO'),
      'POST /api/v1/autenticacion/doble-factor/verificar': errorApi(
        401,
        'CODIGO_DOBLE_FACTOR_INVALIDO',
      ),
    });
    renderizarAplicacion('/ingreso');
    await userEvent.type(await screen.findByLabelText('Código'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('El código no es válido');
    expect(screen.getByLabelText('Código')).toBeEnabled();
  });

  it('activa el doble factor por primera vez y muestra los códigos de recuperación', async () => {
    let completa = false;
    instalarServidorFalso({
      [SESION]: () =>
        completa ? respuestaSesion(sesionDe('administrador')) : errorApi(401, 'NO_AUTENTICADO'),
      [INGRESO]: {
        cuerpo: {
          datos: {
            requiereDobleFactor: true,
            requiereInscripcion: true,
            tokenCsrf: 'token-parcial',
          },
        },
      },
      'POST /api/v1/autenticacion/doble-factor/inscribir': {
        cuerpo: {
          datos: {
            secreto: 'JBSWY3DPEHPK3PXP',
            uriOtpauth: 'otpauth://totp/SIGAUD:admin?secret=JBSWY3DPEHPK3PXP',
          },
        },
      },
      'POST /api/v1/autenticacion/doble-factor/confirmar': () => {
        completa = true;
        return {
          cuerpo: {
            datos: { codigosRecuperacion: ['AAAA-1111', 'BBBB-2222'], tokenCsrf: 'token-completo' },
          },
        };
      },
    });
    renderizarAplicacion('/ingreso');
    await screen.findByLabelText('Usuario');
    await escribirCredenciales('admin', 'demo');

    expect(
      await screen.findByRole('heading', { name: 'Active la verificación en dos pasos' }),
    ).toBeInTheDocument();
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByAltText('Código QR para su aplicación autenticadora')).toBeInTheDocument();
    });
    await userEvent.type(screen.getByLabelText('Código'), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'Activar' }));

    // Los códigos se muestran una sola vez: no se entra a la aplicación hasta confirmarlo.
    expect(
      await screen.findByRole('heading', { name: 'Guarde sus códigos de recuperación' }),
    ).toBeInTheDocument();
    expect(screen.getByText('AAAA-1111')).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Navegación principal' }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ya los guardé' }));
    expect(
      await screen.findByRole('navigation', { name: 'Navegación principal' }),
    ).toBeInTheDocument();
  });

  it('con sesión activa, abrir /ingreso lleva a la aplicación', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/ingreso');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Por aprobar' }),
    ).toBeInTheDocument();
  });
});
