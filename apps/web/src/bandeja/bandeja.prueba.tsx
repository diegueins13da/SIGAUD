import { screen, within } from '@testing-library/react';
import type { ItemBandeja } from '@sigaud/shared';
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
const BANDEJA = 'GET /api/v1/bandeja';

const item = (extra: Partial<ItemBandeja>): ItemBandeja => ({
  id: 'plan_por_aprobar:1',
  tipo: 'plan_por_aprobar',
  referencia: 'INF2027-1-01',
  descripcion: 'Conciliaciones sin firma',
  fecha: null,
  tono: 'neutro',
  enlace: '/hallazgos/1',
  ...extra,
});

/** La fila `n` de una lista que la prueba ya comprobó que tiene esa cantidad. */
function fila(filas: readonly HTMLElement[], n: number): HTMLElement {
  const encontrada = filas[n];
  if (!encontrada) throw new Error(`No está la fila ${String(n)}`);
  return encontrada;
}

describe('bandeja «Por aprobar» (RF-72)', () => {
  it('lista los pendientes en el orden recibido, con su acción, su plazo y un enlace', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [BANDEJA]: {
        cuerpo: {
          datos: [
            item({
              id: 'verificacion_posterior:2',
              tipo: 'verificacion_posterior',
              referencia: 'INF2026-2-01',
              descripcion: 'Respaldos sin pruebas',
              fecha: '2027-03-01',
              tono: 'vencido',
              enlace: '/hallazgos/2',
            }),
            item({}),
          ],
          total: 2,
        },
      },
    });
    renderizarAplicacion('/por-aprobar');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Por aprobar' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('2 pendientes, los más urgentes primero')).toBeInTheDocument();

    const filas = screen
      .getAllByRole('listitem')
      .filter((fila) => fila.classList.contains('bandeja__item'));
    expect(filas).toHaveLength(2);
    expect(
      within(fila(filas, 0)).getByText('Registrar la verificación posterior'),
    ).toBeInTheDocument();
    expect(within(fila(filas, 0)).getByText('Vencido')).toBeInTheDocument();
    expect(within(fila(filas, 0)).getByText(/Venció el/)).toBeInTheDocument();
    // Un pendiente de un hallazgo se revisa en su panel lateral, sin salir de la bandeja.
    expect(within(fila(filas, 0)).getByRole('button', { name: /Revisar/ })).toBeInTheDocument();
    // Sin fecha no hay pastilla de urgencia ni texto de plazo.
    expect(within(fila(filas, 1)).getByText('Revisar el plan de acción')).toBeInTheDocument();
    expect(within(fila(filas, 1)).queryByText('Vencido')).toBeNull();
  });

  it('sin pendientes lo dice con claridad', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/por-aprobar');
    expect(await screen.findByText('No tiene nada pendiente')).toBeInTheDocument();
  });

  it('el área auditada la ve como «Mis pendientes»', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [BANDEJA]: {
        cuerpo: {
          datos: [
            item({
              id: 'hallazgo_por_responder:3',
              tipo: 'hallazgo_por_responder',
              enlace: '/hallazgos/3',
            }),
          ],
          total: 1,
        },
      },
    });
    renderizarAplicacion('/mis-pendientes');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mis pendientes' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Responder el hallazgo')).toBeInTheDocument();
  });

  it('la barra lateral muestra cuántos pendientes hay, también para lectores de pantalla', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [BANDEJA]: { cuerpo: { datos: [item({})], total: 7 } },
    });
    renderizarAplicacion('/dashboard');
    const menu = await screen.findByRole('navigation', { name: 'Navegación principal' });
    expect(
      await within(menu).findByRole('link', { name: 'Por aprobar, 7 pendientes' }),
    ).toBeInTheDocument();
  });
});
