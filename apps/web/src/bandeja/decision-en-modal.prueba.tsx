import type {
  AccionesInforme,
  ItemBandeja,
  RespuestaDetalleInforme,
  RespuestaSolicitudCambio,
} from '@sigaud/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  errorApi,
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
  type RespuestaFalsa,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const BANDEJA = 'GET /api/v1/bandeja';
const ID = '11111111-1111-4111-8111-111111111111';
const LISTA_DE_INFORMES = 'GET /api/v1/informes?pagina=1&tamanoPagina=20';
const LISTA_DE_HALLAZGOS = 'GET /api/v1/hallazgos?pagina=1&tamanoPagina=20';
const SIN_PAGINA = { cuerpo: { datos: [], pagina: 1, tamanoPagina: 20, total: 0 } };
const datos = (valor: unknown): RespuestaFalsa => ({ cuerpo: { datos: valor } });
const sinContenido: RespuestaFalsa = { estado: 204, cuerpo: null };

const item = (extra: Partial<ItemBandeja>): ItemBandeja => ({
  id: `informe_por_emitir:${ID}`,
  tipo: 'informe_por_emitir',
  referencia: 'INF2027-1',
  descripcion: 'Revisión de cartera',
  fecha: null,
  tono: 'neutro',
  enlace: `/informes/${ID}`,
  ...extra,
});

const ACCIONES: AccionesInforme = {
  editar: false,
  eliminar: false,
  enviarRevision: false,
  retirar: false,
  devolver: true,
  emitir: true,
  revertirEmision: false,
  darAcuse: false,
  registrarReunion: false,
  cargarHallazgos: false,
  subirPapeles: false,
  revisarPapeles: false,
};

const informe = (cambios: Partial<RespuestaDetalleInforme> = {}): RespuestaDetalleInforme => ({
  id: ID,
  codigo: 'INF2027-1',
  asunto: 'Revisión de la gestión de cartera',
  origen: 'INF',
  estado: 'en_revision',
  emitidoEn: null,
  version: 2,
  actividad: { codigo: 'U1', nombre: 'Crédito' },
  dueno: { id: 'usuario-auditor', nombre: 'Andrés Molina' },
  notaDevolucion: null,
  carpetaNas: null,
  cantidadHallazgos: 3,
  papelesTrabajo: [],
  reunionCierre: {
    realizadaEl: '2027-03-01',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  },
  distribuciones: [],
  preparacion: {
    papelesRevisados: 2,
    papelesTotal: 2,
    reunionCierre: true,
    listo: true,
    faltantes: [],
  },
  encuesta: null,
  acciones: ACCIONES,
  ...cambios,
});

describe('decidir desde «Por aprobar» sin salir de la bandeja', () => {
  it('emitir un informe: el modal muestra el control de emisión y emite sin abrir el informe', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [BANDEJA]: { cuerpo: { datos: [item({})], total: 1 } },
      [`GET /api/v1/informes/${ID}`]: datos(informe()),
      [`POST /api/v1/informes/${ID}/emitir`]: sinContenido,
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    // No es un enlace: abre el modal en la misma pantalla.
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    const modal = await screen.findByRole('dialog');
    expect(
      within(modal).getByRole('heading', { name: 'Revisar y emitir el informe INF2027-1' }),
    ).toBeInTheDocument();
    expect(within(modal).getByText('Revisión de la gestión de cartera')).toBeInTheDocument();
    expect(within(modal).getByText('Hallazgos: 3 · Lo levantó Andrés Molina')).toBeInTheDocument();
    expect(within(modal).getByText(/papeles de trabajo/i)).toBeInTheDocument();

    await userEvent.click(within(modal).getByRole('button', { name: 'Emitir' }));
    await waitFor(() => {
      expect(
        llamadas.some((llamada) => llamada.clave === `POST /api/v1/informes/${ID}/emitir`),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('con requisitos pendientes no deja emitir y dice qué falta', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [BANDEJA]: { cuerpo: { datos: [item({})], total: 1 } },
      [`GET /api/v1/informes/${ID}`]: datos(
        informe({
          preparacion: {
            papelesRevisados: 0,
            papelesTotal: 2,
            reunionCierre: false,
            listo: false,
            faltantes: ['papeles', 'reunion_cierre'],
          },
        }),
      ),
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).getByRole('button', { name: 'Emitir' })).toBeDisabled();
    expect(within(modal).getByRole('status')).toHaveTextContent(/reunión de cierre/i);
  });

  it('devolver un informe pide la observación y lo devuelve desde el mismo lugar', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [BANDEJA]: { cuerpo: { datos: [item({})], total: 1 } },
      [`GET /api/v1/informes/${ID}`]: datos(informe()),
      [`POST /api/v1/informes/${ID}/devolver`]: sinContenido,
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Devolver' }),
    );
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByRole('textbox'), 'Falta el anexo de cartera');
    await userEvent.click(within(dialogo).getByRole('button', { name: /Devolver/ }));
    await waitFor(() => {
      const envio = llamadas.find(
        (llamada) => llamada.clave === `POST /api/v1/informes/${ID}/devolver`,
      );
      expect(envio?.cuerpo).toEqual({ nota: 'Falta el anexo de cartera' });
    });
  });

  it('quien no puede emitir (lo elaboró) ve por qué, y puede abrir el expediente completo', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [BANDEJA]: { cuerpo: { datos: [item({})], total: 1 } },
      [`GET /api/v1/informes/${ID}`]: datos(
        informe({ acciones: { ...ACCIONES, emitir: false, devolver: false } }),
      ),
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).queryByRole('button', { name: 'Emitir' })).toBeNull();
    expect(within(modal).getByText(/Usted no puede emitir este informe/)).toBeInTheDocument();
    expect(
      within(modal).getByRole('link', { name: 'Abrir el expediente completo' }),
    ).toHaveAttribute('href', `/informes/${ID}`);
  });

  it('dar el acuse de recibo se confirma en un modal', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [BANDEJA]: {
        cuerpo: {
          datos: [item({ id: 'acuse_pendiente:d1', tipo: 'acuse_pendiente' })],
          total: 1,
        },
      },
      [`POST /api/v1/informes/${ID}/acuse`]: sinContenido,
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    const modal = await screen.findByRole('alertdialog');
    await userEvent.click(within(modal).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => {
      expect(
        llamadas.some((llamada) => llamada.clave === `POST /api/v1/informes/${ID}/acuse`),
      ).toBe(true);
    });
  });

  it('una solicitud de cambio al PAAR se aprueba o se rechaza con su detalle a la vista', async () => {
    const solicitud: RespuestaSolicitudCambio = {
      id: 'sol-1',
      tipo: 'cancelar',
      estado: 'pendiente',
      actividadId: 'a1',
      codigoActividad: 'U5',
      nombreActividad: 'Tesorería',
      datos: {},
      motivo: 'El proceso se fusionó con otro',
      solicitadoPor: 'Andrés Molina',
      solicitadoEn: '2027-03-01T15:00:00.000Z',
      resueltoPor: null,
      resueltoEn: null,
      motivoRechazo: null,
    };
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [BANDEJA]: {
        cuerpo: {
          datos: [
            item({
              id: 'solicitud_cambio_plan:sol-1',
              tipo: 'solicitud_cambio_plan',
              referencia: 'U5',
              enlace: '/paar/2027',
            }),
          ],
          total: 1,
        },
      },
      'GET /api/v1/planes': datos([]),
      'GET /api/v1/planes/2027/solicitudes-cambio': datos([solicitud]),
      'POST /api/v1/planes/2027/solicitudes-cambio/sol-1/aprobar': sinContenido,
    });
    renderizarAplicacion('/paar');
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    const modal = await screen.findByRole('dialog');
    expect(await within(modal).findByText('El proceso se fusionó con otro')).toBeInTheDocument();
    expect(within(modal).getByText('Andrés Molina')).toBeInTheDocument();
    await userEvent.click(within(modal).getByRole('button', { name: 'Aprobar' }));
    await waitFor(() => {
      expect(
        llamadas.some(
          (llamada) =>
            llamada.clave === 'POST /api/v1/planes/2027/solicitudes-cambio/sol-1/aprobar',
        ),
      ).toBe(true);
    });
  });

  it('lo que exige leer el expediente de un hallazgo se abre en un panel lateral, sin salir de la pantalla', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [BANDEJA]: {
        cuerpo: {
          datos: [
            item({
              id: 'plan_por_aprobar:1',
              tipo: 'plan_por_aprobar',
              enlace: '/hallazgos/1',
            }),
          ],
          total: 1,
        },
      },
      [LISTA_DE_HALLAZGOS]: SIN_PAGINA,
      'GET /api/v1/bandeja/resumen': datos({ hoy: '2027-03-10', auditor: null, area: null }),
      'GET /api/v1/hallazgos/1': errorApi(500, 'ERROR_INTERNO'),
    });
    renderizarAplicacion('/hallazgos');
    await userEvent.click(await screen.findByRole('button', { name: /Revisar/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('No se pudo cargar el hallazgo.')).toBeInTheDocument();
  });

  it('lo que se completa en un formulario del informe sigue siendo un enlace a su pantalla', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [BANDEJA]: {
        cuerpo: {
          datos: [
            item({
              id: 'informe_devuelto:1',
              tipo: 'informe_devuelto',
              enlace: `/informes/${ID}`,
            }),
          ],
          total: 1,
        },
      },
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    expect(await screen.findByRole('link', { name: /Abrir/ })).toHaveAttribute(
      'href',
      `/informes/${ID}`,
    );
    expect(screen.queryByRole('button', { name: /Revisar/ })).toBeNull();
  });

  it('el menú lleva un contador por pantalla con lo que espera la acción de la persona', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [BANDEJA]: {
        cuerpo: {
          datos: [
            item({}),
            item({ id: 'a:1', tipo: 'acuse_pendiente' }),
            item({
              id: 'solicitud_cambio_plan:1',
              tipo: 'solicitud_cambio_plan',
              enlace: '/paar/2027',
            }),
            item({ id: 'plan_por_aprobar:1', tipo: 'plan_por_aprobar', enlace: '/hallazgos/1' }),
            item({ id: 'plan_por_aprobar:2', tipo: 'plan_por_aprobar', enlace: '/hallazgos/2' }),
            item({ id: 'plan_por_aprobar:3', tipo: 'plan_por_aprobar', enlace: '/hallazgos/3' }),
          ],
          total: 6,
        },
      },
      [LISTA_DE_INFORMES]: SIN_PAGINA,
    });
    renderizarAplicacion('/informes');
    const menu = await screen.findByRole('navigation', { name: 'Navegación principal' });
    expect(
      await within(menu).findByRole('link', { name: 'PAAR, 1 pendientes' }),
    ).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Informes, 2 pendientes' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Hallazgos, 3 pendientes' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('«Por aprobar» ya no es una pantalla: los enlaces viejos llevan al inicio', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [BANDEJA]: { cuerpo: { datos: [], total: 0 } },
      [LISTA_DE_HALLAZGOS]: SIN_PAGINA,
      'GET /api/v1/bandeja/resumen': datos({ hoy: '2027-03-10', auditor: null, area: null }),
    });
    renderizarAplicacion('/por-aprobar');
    expect(await screen.findByRole('heading', { level: 1, name: 'Hallazgos' })).toBeInTheDocument();
  });
});
