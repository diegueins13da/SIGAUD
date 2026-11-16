import type { FilaBitacora } from '@sigaud/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
const LISTA = 'GET /api/v1/bitacora?pagina=1&tamanoPagina=25';

const fila = (extra: Partial<FilaBitacora>): FilaBitacora => ({
  id: '10',
  ocurridoEn: '2027-03-10T15:00:00.000Z',
  nombreActor: 'Andrés Molina',
  rolActor: 'auditor',
  ip: null,
  accion: 'informe.creado',
  entidad: 'informe',
  entidadId: 'abc',
  antes: null,
  despues: { asunto: 'Cartera' },
  ...extra,
});

describe('bitácora del sistema (RF-105)', () => {
  it('lista quién hizo qué, muestra el antes y el después y exporta lo filtrado', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [
            fila({}),
            fila({
              id: '9',
              nombreActor: null,
              rolActor: null,
              accion: 'respaldo.completado',
              antes: null,
              despues: null,
            }),
          ],
          pagina: 1,
          tamanoPagina: 25,
          total: 2,
        },
      },
    });
    renderizarAplicacion('/administracion/bitacora');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bitácora del sistema' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('informe.creado')).toBeInTheDocument();
    // Una acción del sistema no tiene persona.
    expect(screen.getByText('El sistema')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Ver el detalle/ }));
    expect(screen.getByText(/"asunto": "Cartera"/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Exportar a CSV/ })).toHaveAttribute(
      'href',
      '/api/v1/bitacora?formato=csv',
    );
  });

  it('verificar la cadena dice con palabras si está íntegra', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [LISTA]: { cuerpo: { datos: [], pagina: 1, tamanoPagina: 25, total: 0 } },
      'GET /api/v1/bitacora/verificar': {
        cuerpo: { datos: { valida: true, revisadas: 120, idRoto: null } },
      },
    });
    renderizarAplicacion('/administracion/bitacora');
    await userEvent.click(await screen.findByRole('button', { name: /Verificar la cadena/ }));
    const estado = await screen.findByRole('status');
    expect(within(estado).getByText(/se revisaron 120 registros/)).toBeInTheDocument();
  });

  it('quien no tiene el permiso no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('gerencia')) });
    renderizarAplicacion('/administracion/bitacora');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
  });
});
