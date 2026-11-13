import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RespuestaNotificacion } from '@sigaud/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const LISTA = 'GET /api/v1/notificaciones';

const notificacion = (extra: Partial<RespuestaNotificacion>): RespuestaNotificacion => ({
  id: '11111111-1111-4111-8111-111111111111',
  tipo: 'informe_emitido',
  titulo: 'Informe INF2027-1: presente su plan de acción',
  cuerpo: 'Se emitió el informe INF2027-1.',
  enlace: null,
  leida: false,
  creadaEn: '2027-03-10T15:00:00.000Z',
  ...extra,
});

async function abrirCampana() {
  const boton = await screen.findByRole('button', { name: /^Notificaciones/ });
  await userEvent.click(boton);
  return { boton };
}

describe('campana de notificaciones (RF-72)', () => {
  it('sin notificaciones no muestra el globo y avisa que no hay ninguna', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/dashboard');
    const { boton } = await abrirCampana();
    expect(boton).toHaveAccessibleName('Notificaciones, ninguna sin leer');
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('No tiene notificaciones.')).toBeInTheDocument();
  });

  it('muestra cuántas siguen sin leer y la lista con las nuevas marcadas', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [LISTA]: {
        cuerpo: {
          datos: [
            notificacion({}),
            notificacion({
              id: '22222222-2222-4222-8222-222222222222',
              titulo: 'Hallazgo H-1: vencido',
              leida: true,
            }),
          ],
          noLeidas: 1,
        },
      },
    });
    renderizarAplicacion('/dashboard');
    const { boton } = await abrirCampana();
    expect(boton).toHaveAccessibleName('Notificaciones, 1 sin leer');
    const panel = screen.getByRole('region', { name: 'Notificaciones' });
    const items = within(panel).getAllByRole('button', { name: /INF2027-1|H-1/ });
    expect(items).toHaveLength(2);
    expect(items.map((item) => within(item).queryByText('Nueva') !== null)).toEqual([true, false]);
  });

  it('al elegir una notificación la marca como leída y lleva a su pantalla', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [LISTA]: {
        cuerpo: { datos: [notificacion({ id, enlace: '/dashboard' })], noLeidas: 1 },
      },
      [`POST /api/v1/notificaciones/${id}/leer`]: { estado: 204 },
    });
    renderizarAplicacion('/hallazgos-inexistentes');
    await abrirCampana();
    await userEvent.click(screen.getByRole('button', { name: /presente su plan de acción/ }));
    await waitFor(() => {
      expect(llamadas.map((llamada) => llamada.clave)).toContain(
        `POST /api/v1/notificaciones/${id}/leer`,
      );
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).toBeNull();
  });

  it('«Marcar todas como leídas» está disponible solo con notificaciones sin leer', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [LISTA]: { cuerpo: { datos: [notificacion({})], noLeidas: 1 } },
      'POST /api/v1/notificaciones/leer-todas': { estado: 204 },
    });
    renderizarAplicacion('/dashboard');
    await abrirCampana();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }));
    await waitFor(() => {
      expect(llamadas.map((llamada) => llamada.clave)).toContain(
        'POST /api/v1/notificaciones/leer-todas',
      );
    });
  });

  it('Escape cierra el panel y devuelve el foco al botón', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/dashboard');
    const { boton } = await abrirCampana();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).toBeNull();
    expect(boton).toHaveFocus();
  });
});
