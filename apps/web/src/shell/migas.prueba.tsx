import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { instalarServidorFalso, reiniciarEntorno } from '../soporte-pruebas/entorno';
import { BarraSuperior } from './BarraSuperior';
import { MigasProveedor, useMigas, useMigasExtra } from './migas';

const envoltorio = ({ children }: { children: ReactNode }) => (
  <MigasProveedor>{children}</MigasProveedor>
);

describe('migas', () => {
  it('una pantalla de detalle agrega su tramo y al salir desaparece', () => {
    const { result, rerender, unmount } = renderHook(
      ({ codigo }: { codigo: string | undefined }) => {
        useMigas(codigo ? [{ texto: codigo }] : []);
        return useMigasExtra();
      },
      { wrapper: envoltorio, initialProps: { codigo: undefined as string | undefined } },
    );
    expect(result.current).toEqual([]);
    rerender({ codigo: 'INF2027-1-01' });
    expect(result.current).toEqual([{ texto: 'INF2027-1-01' }]);
    unmount();
  });

  it('sin proveedor no hace nada en vez de fallar', () => {
    const { result } = renderHook(() => {
      useMigas([{ texto: 'X' }]);
      return useMigasExtra();
    });
    expect(result.current).toEqual([]);
  });
});

describe('BarraSuperior: la ruta', () => {
  afterEach(reiniciarEntorno);

  const propiedades = {
    nombreUsuario: 'Paola Vega',
    nombreRol: 'Jefatura',
    alAbrirMenu: () => undefined,
    alSalir: () => undefined,
  };

  it('los tramos anteriores son enlaces y el último marca dónde está la persona', () => {
    // La campana de la barra consulta las notificaciones: el servidor falso responde lista vacía.
    instalarServidorFalso({});
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <BarraSuperior
            {...propiedades}
            migas={[
              { texto: 'Horizonte Andino' },
              { texto: 'Hallazgos', ruta: '/hallazgos' },
              { texto: 'INF2027-1-01' },
            ]}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole('link', { name: 'Hallazgos' })).toHaveAttribute('href', '/hallazgos');
    expect(screen.getByText('INF2027-1-01')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Horizonte Andino').closest('a')).toBeNull();
  });
});
