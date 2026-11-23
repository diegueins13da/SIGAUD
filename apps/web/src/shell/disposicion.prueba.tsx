import { screen, within } from '@testing-library/react';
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

describe('estructura de pantalla', () => {
  it('muestra el menú del rol, la cooperativa y el usuario con el nombre configurado del rol', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor', 'Rosa Paredes')) });
    renderizarAplicacion('/hallazgos');

    const menu = await screen.findByRole('navigation', { name: 'Navegación principal' });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((enlace) => enlace.textContent),
    ).toEqual(['Dashboard', 'PAAR', 'Informes', 'Hallazgos', 'Reportes', 'Informe trimestral']);
    expect(within(menu).getByRole('link', { name: 'Hallazgos' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const barra = screen.getByRole('banner');
    expect(within(barra).getByText('Rosa Paredes')).toBeInTheDocument();
    expect(within(barra).getByText('Rol auditor')).toBeInTheDocument();
    const ruta = within(barra).getByRole('navigation', { name: 'Ruta de navegación' });
    expect(
      within(ruta)
        .getAllByRole('listitem')
        .map((tramo) => tramo.textContent),
    ).toEqual(['Horizonte Andino', 'Hallazgos']);
    expect(within(ruta).getByText('Hallazgos')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByRole('heading', { level: 1, name: 'Hallazgos' })).toBeInTheDocument();
  });

  it('la raíz lleva a la primera opción del rol', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('administrador')) });
    renderizarAplicacion('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cargos y titulares' }),
    ).toBeInTheDocument();
  });

  it('una sección sin permiso muestra "sin acceso" en lugar de su contenido', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditado')) });
    renderizarAplicacion('/administracion/sistema');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'No tiene acceso a esta sección' }),
    ).toBeInTheDocument();
  });

  it('una dirección inexistente muestra "no encontramos esa página"', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/no-existe');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'No encontramos esa página' }),
    ).toBeInTheDocument();
  });

  it('tiene un enlace para saltar al contenido', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/dashboard');
    expect(await screen.findByRole('link', { name: 'Saltar al contenido' })).toHaveAttribute(
      'href',
      '#contenido',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'contenido');
  });

  it('recuerda por usuario si la barra lateral está plegada', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    const { unmount } = renderizarAplicacion('/dashboard');

    await userEvent.click(await screen.findByRole('button', { name: 'Plegar el menú' }));
    expect(screen.getByRole('button', { name: 'Desplegar el menú' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    // Plegada, los enlaces conservan su nombre accesible aunque solo se vean los íconos.
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(localStorage.getItem('sigaud.barra-plegada.usuario-auditor')).toBe('si');

    unmount();
    renderizarAplicacion('/dashboard');
    expect(await screen.findByRole('button', { name: 'Desplegar el menú' })).toBeInTheDocument();
  });

  it('salir cierra la sesión en la API y vuelve al ingreso', async () => {
    let cerrada = false;
    const { llamadas } = instalarServidorFalso({
      [SESION]: () =>
        cerrada ? errorApi(401, 'NO_AUTENTICADO') : respuestaSesion(sesionDe('auditor')),
      'POST /api/v1/autenticacion/salida': () => {
        cerrada = true;
        return { estado: 204 };
      },
    });
    renderizarAplicacion('/dashboard');
    await userEvent.click(await screen.findByRole('button', { name: 'Salir' }));
    expect(await screen.findByRole('heading', { name: 'Ingreso a SIGAUD' })).toBeInTheDocument();
    const salida = llamadas.find(
      (llamada) => llamada.clave === 'POST /api/v1/autenticacion/salida',
    );
    expect(salida?.cabeceras['X-CSRF-Token']).toBe('token-csrf-de-prueba');
  });

  it('abre el menú desplegable del celular y lo cierra con Esc', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/dashboard');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir el menú' }));
    // La cortina que cubre el contenido es el botón "Cerrar" y solo existe con el menú abierto.
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
  });
});
