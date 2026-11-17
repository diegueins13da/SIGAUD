import type { DatosDelTraspaso, PrevisualizacionTraspaso, RespuestaCargo } from '@sigaud/shared';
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
const LISTA = 'GET /api/v1/administracion/cargos';

const cargo = (extra: Partial<RespuestaCargo> = {}): RespuestaCargo => ({
  id: 'c1',
  area: 'Tesorería',
  denominacion: 'Jefatura',
  aliasCorreo: null,
  nombreJefe: null,
  correoJefe: null,
  version: 1,
  titular: {
    id: 't1',
    nombre: 'Luis Andrade',
    correo: 'luis@ejemplo.test',
    desde: '2026-01-01',
    confirmado: true,
    venceTraspasoEn: null,
  },
  suplencias: [],
  hallazgosAbiertos: 2,
  hallazgosTotales: 3,
  ...extra,
});

describe('cargos, titulares y suplencias (RF-60 a RF-63)', () => {
  it('lista los cargos con su titular, su suplente y lo que falta confirmar', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [
            cargo(),
            cargo({
              id: 'c2',
              area: 'Cartera',
              titular: {
                id: 't2',
                nombre: 'Marta Paredes',
                correo: 'marta@ejemplo.test',
                desde: '2027-03-10',
                confirmado: false,
                venceTraspasoEn: '2027-03-25T00:00:00.000Z',
              },
              suplencias: [
                {
                  id: 's1',
                  nombre: 'Ana Zambrano',
                  correo: 'ana@ejemplo.test',
                  desde: '2027-03-01',
                  hasta: '2027-03-31',
                  estado: 'vigente',
                },
              ],
            }),
          ],
        },
      },
    });
    renderizarAplicacion('/administracion/cargos');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cargos y titulares' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Tesorería')).toBeInTheDocument();
    expect(screen.getByText('Luis Andrade')).toBeInTheDocument();
    expect(screen.getByText('Falta confirmar')).toBeInTheDocument();
    expect(screen.getByText(/Ana Zambrano \(hasta el/)).toBeInTheDocument();
  });

  it('el cambio de titular se revisa antes de enviarse y entonces se confirma', async () => {
    const previa: PrevisualizacionTraspaso = {
      asunto: 'Traspaso de hallazgos del cargo Tesorería',
      destinatarios: ['marta@ejemplo.test'],
      conCopia: ['jefatura@ejemplo.test'],
      hallazgos: [
        {
          codigo: 'H-001',
          titulo: 'Conciliaciones sin firma',
          estado: 'abierto',
          fechaCompromiso: null,
        },
      ],
    };
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      'POST /api/v1/administracion/cargos/c1/cambio-titular/previsualizar': {
        cuerpo: { datos: previa },
      },
      'POST /api/v1/administracion/cargos/c1/cambio-titular': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el titular de Tesorería' }),
    );
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialogo).getByLabelText('Nombre del nuevo titular'),
      'Marta Paredes',
    );
    await userEvent.type(
      within(dialogo).getByLabelText('Correo del nuevo titular'),
      'marta@ejemplo.test',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Revisar el aviso' }));
    expect(await within(dialogo).findByText(/H-001/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/jefatura@ejemplo.test/)).toBeInTheDocument();
    // Nada se envía hasta confirmar.
    expect(
      llamadas.some((l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular'),
    ).toBe(false);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar el cambio' }));
    await screen.findByText(/Titular cambiado/);
    const envio = llamadas.find(
      (l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular',
    );
    expect(envio?.cuerpo).toMatchObject({ nombre: 'Marta Paredes', correo: 'marta@ejemplo.test' });
  });

  it('un cargo con hallazgos no se elimina y el motivo es obligatorio', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      'DELETE /api/v1/administracion/cargos/c1': errorApi(422, 'CARGO_CON_HALLAZGOS'),
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar el cargo' }));
    expect(await within(dialogo).findByText('Escriba el motivo.')).toBeInTheDocument();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Área fusionada');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar el cargo' }));
    expect(
      await within(dialogo).findByText(/tiene hallazgos y no se puede eliminar/),
    ).toBeInTheDocument();
  });

  it('quien no administra el sistema no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/administracion/cargos');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
  });
});

describe('enlace de traspaso (F-09)', () => {
  const datos = (extra: Partial<DatosDelTraspaso> = {}): DatosDelTraspaso => ({
    cargo: 'Tesorería',
    titular: 'Marta Paredes',
    desde: '2027-03-10',
    vence: '2027-03-25T00:00:00.000Z',
    confirmado: false,
    hallazgos: [
      {
        codigo: 'H-001',
        titulo: 'Conciliaciones sin firma',
        estado: 'abierto',
        fechaCompromiso: null,
      },
    ],
    ...extra,
  });

  it('muestra los hallazgos que pasan al cargo y confirma la recepción sin iniciar sesión', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'GET /api/v1/traspaso/abc123': { cuerpo: { datos: datos() } },
      'POST /api/v1/traspaso/abc123/confirmar': { estado: 204 },
    });
    renderizarAplicacion('/traspaso/abc123');
    expect(await screen.findByText(/Conciliaciones sin firma/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmo que recibí el traspaso' }));
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/traspaso/abc123/confirmar')).toBe(true);
  });

  it('un enlace vencido o inventado lo dice con palabras', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'GET /api/v1/traspaso/malo': errorApi(404, 'NO_ENCONTRADO'),
    });
    renderizarAplicacion('/traspaso/malo');
    expect(await screen.findByRole('alert')).toHaveTextContent(/no es válido o ya venció/);
  });
});
