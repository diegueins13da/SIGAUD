import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  errorApi,
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const PROVEEDORES = 'GET /api/v1/autenticacion/proveedores';

describe('ingreso con Microsoft Entra ID (RF-03)', () => {
  it('con Entra habilitado ofrece «Ingresar con Microsoft» junto al formulario', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      [PROVEEDORES]: { cuerpo: { datos: { local: true, ldap: false, entra: true } } },
    });
    renderizarAplicacion('/ingreso');
    const enlace = await screen.findByRole('link', { name: /Ingresar con Microsoft/ });
    expect(enlace).toHaveAttribute('href', '/api/v1/autenticacion/entra/inicio');
    expect(screen.getByLabelText('Usuario')).toBeInTheDocument();
  });

  it('si solo hay Entra, no se muestra el formulario de usuario y contraseña', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      [PROVEEDORES]: { cuerpo: { datos: { local: false, ldap: false, entra: true } } },
    });
    renderizarAplicacion('/ingreso');
    await screen.findByRole('link', { name: /Ingresar con Microsoft/ });
    expect(screen.queryByLabelText('Usuario')).not.toBeInTheDocument();
  });

  it('sin Entra habilitado no hay botón de Microsoft', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      [PROVEEDORES]: { cuerpo: { datos: { local: true, ldap: true, entra: false } } },
    });
    renderizarAplicacion('/ingreso');
    await screen.findByLabelText('Usuario');
    expect(screen.queryByRole('link', { name: /Ingresar con Microsoft/ })).not.toBeInTheDocument();
  });

  it.each([
    ['entra_sin_cuenta', /no está registrada en SIGAUD/],
    ['entra_cancelado', /Canceló el ingreso con Microsoft/],
    ['entra_invalido', /No se pudo completar el ingreso con Microsoft/],
  ])(
    'si Microsoft devuelve a la persona con %s, se lo dice con palabras',
    async (motivo, texto) => {
      instalarServidorFalso({
        [SESION]: errorApi(401, 'NO_AUTENTICADO'),
        [PROVEEDORES]: { cuerpo: { datos: { local: true, ldap: false, entra: true } } },
      });
      renderizarAplicacion(`/ingreso?error=${motivo}`);
      expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    },
  );
});
