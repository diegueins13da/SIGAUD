import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
} from '../soporte-pruebas/entorno';
import { LimiteDeErrores } from './LimiteDeErrores';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';

describe('cambio de pantalla (QA-04, FE-02)', () => {
  it('el contenido vuelve arriba, el foco pasa a él y el título de la pestaña dice dónde está', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/dashboard');
    const principal = await screen.findByRole('main');
    await waitFor(() => {
      expect(document.title).toBe('Dashboard · Horizonte Andino');
    });

    principal.scrollTop = 480;
    const menu = screen.getByRole('navigation', { name: 'Navegación principal' });
    await userEvent.click(within(menu).getByRole('link', { name: 'Por aprobar' }));

    await waitFor(() => {
      expect(document.title).toBe('Por aprobar · Horizonte Andino');
    });
    expect(principal.scrollTop).toBe(0);
    expect(principal).toHaveFocus();
  });
});

describe('LimiteDeErrores (FE-01)', () => {
  function Rota(): never {
    throw new Error('fallo de prueba');
  }

  it('si una pantalla falla muestra un mensaje con salida en lugar de dejar la página en blanco', () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <LimiteDeErrores>
        <Rota />
      </LimiteDeErrores>,
    );
    expect(screen.getByText('Algo salió mal en esta pantalla')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    // El detalle técnico va a la consola, no a la pantalla.
    expect(screen.queryByText('fallo de prueba')).toBeNull();
    expect(consola).toHaveBeenCalled();
    consola.mockRestore();
  });

  it('si el componente ya funciona, «Reintentar» lo vuelve a mostrar', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let falla = true;
    function Intermitente() {
      if (falla) throw new Error('una vez');
      return <p>Todo bien</p>;
    }
    render(
      <LimiteDeErrores>
        <Intermitente />
      </LimiteDeErrores>,
    );
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByText('Todo bien')).toBeInTheDocument();
    consola.mockRestore();
  });
});
