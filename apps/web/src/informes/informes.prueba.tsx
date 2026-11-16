import type {
  AccionesInforme,
  ClaveRolBase,
  RespuestaDetalleInforme,
  RespuestaPapelTrabajo,
  RespuestaResumenInforme,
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
const BASE = '/api/v1/informes';
const ID = '11111111-1111-4111-8111-111111111111';
const ID_PAPEL = '22222222-2222-4222-8222-222222222222';
const ID_ARCHIVO = '33333333-3333-4333-8333-333333333333';

const datos = (valor: unknown): RespuestaFalsa => ({ cuerpo: { datos: valor } });

const SIN_ACCIONES: AccionesInforme = {
  editar: false,
  eliminar: false,
  enviarRevision: false,
  retirar: false,
  devolver: false,
  emitir: false,
  revertirEmision: false,
  darAcuse: false,
  registrarReunion: false,
  cargarHallazgos: false,
  subirPapeles: false,
  revisarPapeles: false,
};

const PAPEL: RespuestaPapelTrabajo = {
  id: ID_PAPEL,
  nombre: 'Conciliación de cartera.xlsx',
  tipo: 'nas',
  url: null,
  archivoId: ID_ARCHIVO,
  tamanoBytes: 20480,
  sha256: 'a'.repeat(64),
  subidoPor: 'Andrés Molina',
  subidoEn: '2027-03-01T15:00:00.000Z',
  revisado: false,
  revisadoPor: null,
  revisadoEn: null,
};

function informe(cambios: Partial<RespuestaDetalleInforme> = {}): RespuestaDetalleInforme {
  return {
    id: ID,
    codigo: 'INF2027-1',
    asunto: 'Revisión de la gestión de cartera',
    origen: 'INF',
    estado: 'borrador',
    emitidoEn: null,
    version: 2,
    actividad: { codigo: 'U1', nombre: 'Crédito' },
    dueno: { id: 'usuario-auditor', nombre: 'Andrés Molina' },
    notaDevolucion: null,
    carpetaNas: '2027/INF2027-1',
    cantidadHallazgos: 3,
    papelesTrabajo: [PAPEL],
    reunionCierre: null,
    distribuciones: [],
    preparacion: {
      papelesRevisados: 0,
      papelesTotal: 1,
      reunionCierre: false,
      listo: false,
      faltantes: ['papeles', 'reunion_cierre'],
    },
    encuesta: null,
    acciones: SIN_ACCIONES,
    ...cambios,
  };
}

const resumen = (cambios: Partial<RespuestaResumenInforme>): RespuestaResumenInforme => ({
  id: ID,
  codigo: 'INF2027-1',
  asunto: 'Revisión de la gestión de cartera',
  origen: 'INF',
  estado: 'borrador',
  emitidoEn: null,
  version: 2,
  ...cambios,
});

function servidor(
  rol: ClaveRolBase,
  rutas: Record<string, RespuestaFalsa | ((cuerpo: unknown) => RespuestaFalsa)> = {},
  elInforme: RespuestaDetalleInforme = informe(),
) {
  return instalarServidorFalso({
    [SESION]: respuestaSesion(sesionDe(rol)),
    [`GET ${BASE}?pagina=1&tamanoPagina=20`]: {
      cuerpo: {
        datos: [
          resumen({}),
          resumen({
            id: '44444444-4444-4444-8444-444444444444',
            codigo: 'INT2026-7',
            asunto: 'Seguimiento de la gestión de liquidez',
            origen: 'INT',
            estado: 'emitido',
            emitidoEn: '2026-11-20T15:00:00.000Z',
          }),
        ],
        pagina: 1,
        tamanoPagina: 20,
        total: 2,
      },
    },
    [`GET ${BASE}/${ID}`]: datos(elInforme),
    [`GET /api/v1/hallazgos?informeId=${ID}&tamanoPagina=100`]: {
      cuerpo: { datos: [], pagina: 1, tamanoPagina: 100, total: 0 },
    },
    [`GET /api/v1/planes/${String(new Date().getFullYear())}/actividades`]: datos([]),
    ...rutas,
  });
}

const llamadasA = (llamadas: { clave: string; cuerpo: unknown }[], clave: string) =>
  llamadas.filter((l) => l.clave === clave);

describe('lista de informes', () => {
  it('muestra cada informe con su tipo y su estado', async () => {
    servidor('auditor');
    renderizarAplicacion('/informes');
    const tabla = await screen.findByRole('table', { name: 'Informes de auditoría' });
    expect(within(tabla).getByText('INF2027-1')).toBeInTheDocument();
    expect(within(tabla).getByText('Borrador')).toBeInTheDocument();
    expect(within(tabla).getByText('Auditoría Informática')).toBeInTheDocument();
    expect(within(tabla).getByText('INT2026-7')).toBeInTheDocument();
    const fila = within(tabla).getByText('INT2026-7').closest('tr');
    expect(within(fila as HTMLElement).getByText('Emitido')).toBeInTheDocument();
  });

  it('filtra por estado y pide solo esos informes a la API', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`GET ${BASE}?pagina=1&tamanoPagina=20&estado=emitido`]: {
        cuerpo: {
          datos: [resumen({ codigo: 'INT2026-7', estado: 'emitido' })],
          pagina: 1,
          tamanoPagina: 20,
          total: 1,
        },
      },
    });
    renderizarAplicacion('/informes');
    await screen.findByRole('table', { name: 'Informes de auditoría' });
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'emitido');
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `GET ${BASE}?pagina=1&tamanoPagina=20&estado=emitido`),
      ).toHaveLength(1);
    });
    expect(await screen.findByText('INT2026-7')).toBeInTheDocument();
  });

  it('registra un informe nuevo y abre su detalle', async () => {
    const { llamadas } = servidor('auditor', {
      [`POST ${BASE}`]: { estado: 201, cuerpo: { datos: { id: ID, codigo: 'INF2027-1' } } },
    });
    renderizarAplicacion('/informes');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo informe' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo informe' });
    await userEvent.type(
      within(modal).getByLabelText('Asunto'),
      'Revisión de la gestión de cartera',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar informe' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'INF2027-1' })).toBeInTheDocument();
    expect(llamadasA(llamadas, `POST ${BASE}`)[0]?.cuerpo).toEqual({
      asunto: 'Revisión de la gestión de cartera',
      origen: 'INF',
    });
  });

  it('sin asunto no se envía nada', async () => {
    const { llamadas } = servidor('auditor');
    renderizarAplicacion('/informes');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo informe' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo informe' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar informe' }));
    expect(await within(modal).findByText('Revise los datos ingresados.')).toBeInTheDocument();
    expect(llamadasA(llamadas, `POST ${BASE}`)).toHaveLength(0);
  });

  it('Gerencia ve los informes emitidos para dar su acuse, pero no puede crearlos', async () => {
    servidor('gerencia');
    renderizarAplicacion('/informes');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Informes de auditoría' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nuevo informe/ })).toBeNull();
  });
});

describe('detalle del informe', () => {
  it('muestra los datos, los requisitos de emisión y los papeles', async () => {
    servidor('auditor');
    renderizarAplicacion(`/informes/${ID}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'INF2027-1' })).toBeInTheDocument();
    expect(screen.getByText('Revisión de la gestión de cartera')).toBeInTheDocument();
    expect(screen.getByText('Faltan requisitos para emitir.')).toBeInTheDocument();
    expect(screen.getByText('Papeles de trabajo con visto bueno: 0 de 1')).toBeInTheDocument();
    expect(screen.getByText('Reunión de cierre registrada')).toBeInTheDocument();
    const papeles = screen.getByRole('table', { name: 'Papeles de trabajo del informe' });
    expect(within(papeles).getByText('Conciliación de cartera.xlsx')).toBeInTheDocument();
    expect(within(papeles).getByText('20 KB')).toBeInTheDocument();
    expect(within(papeles).getByText('Pendiente')).toBeInTheDocument();
    expect(within(papeles).getByRole('link', { name: /Descargar: Conciliación/ })).toHaveAttribute(
      'href',
      `/api/v1/archivos/${ID_ARCHIVO}`,
    );
    expect(screen.getByText('2027/INF2027-1')).toBeInTheDocument();
  });

  it('solo se ofrecen las acciones que la API habilitó', async () => {
    servidor(
      'auditor',
      {},
      informe({ acciones: { ...SIN_ACCIONES, editar: true, eliminar: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'INF2027-1' });
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar borrador' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar a revisión' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Emitir informe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Subir archivos' })).not.toBeInTheDocument();
  });

  it('envía el informe a revisión tras confirmar', async () => {
    const { llamadas } = servidor(
      'auditor',
      { [`POST ${BASE}/${ID}/enviar-revision`]: { estado: 204 } },
      informe({ acciones: { ...SIN_ACCIONES, enviarRevision: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar a revisión' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(llamadasA(llamadas, `POST ${BASE}/${ID}/enviar-revision`)).toHaveLength(0);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/${ID}/enviar-revision`)).toHaveLength(1);
    });
    expect(await screen.findByText('Informe enviado a revisión.')).toBeInTheDocument();
  });

  it('un informe devuelto muestra la observación de la Jefatura', async () => {
    servidor(
      'auditor',
      {},
      informe({ estado: 'devuelto', notaDevolucion: 'Falta el acta de la reunión' }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    expect(await screen.findByText('Devuelto con una observación')).toBeInTheDocument();
    expect(screen.getByText('Falta el acta de la reunión')).toBeInTheDocument();
  });

  it('la Jefatura devuelve el informe con una observación obligatoria', async () => {
    const { llamadas } = servidor(
      'jefatura_auditoria',
      { [`POST ${BASE}/${ID}/devolver`]: { estado: 204 } },
      informe({ estado: 'en_revision', acciones: { ...SIN_ACCIONES, devolver: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Devolver' }));
    const modal = await screen.findByRole('dialog', { name: 'Devolver el informe' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    expect(await within(modal).findByText(/motivo/i)).toBeInTheDocument();
    expect(llamadasA(llamadas, `POST ${BASE}/${ID}/devolver`)).toHaveLength(0);

    await userEvent.type(within(modal).getByLabelText('Observación'), 'Falta el acta');
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/${ID}/devolver`)[0]?.cuerpo).toEqual({
        nota: 'Falta el acta',
      });
    });
  });

  it('con requisitos pendientes «Emitir informe» no actúa y dice qué falta', async () => {
    servidor(
      'jefatura_auditoria',
      {},
      informe({ estado: 'en_revision', acciones: { ...SIN_ACCIONES, emitir: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    const boton = await screen.findByRole('button', { name: 'Emitir informe' });
    expect(boton).toHaveAttribute('aria-disabled', 'true');
    expect(boton).toHaveAccessibleDescription(
      'Aún no se puede emitir: 1 papeles sin visto bueno y falta registrar la reunión de cierre.',
    );
    await userEvent.click(boton);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('si otra persona cambió los requisitos mientras tanto, al emitir explica qué falta', async () => {
    servidor(
      'jefatura_auditoria',
      {
        [`POST ${BASE}/${ID}/emitir`]: {
          estado: 422,
          cuerpo: {
            error: {
              codigo: 'INFORME_NO_LISTO',
              mensaje: 'x',
              detalles: { faltantes: ['papeles', 'reunion_cierre'] },
            },
          },
        },
      },
      informe({
        estado: 'en_revision',
        acciones: { ...SIN_ACCIONES, emitir: true },
        preparacion: {
          papelesRevisados: 1,
          papelesTotal: 1,
          reunionCierre: true,
          listo: true,
          faltantes: [],
        },
      }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Emitir informe' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Emitir' }));
    expect(
      await screen.findByText(
        /Todavía no se puede emitir el informe\. Falta: papeles de trabajo sin visto bueno, reunión de cierre sin registrar\./,
      ),
    ).toBeInTheDocument();
  });

  it('la Jefatura da el visto bueno a un papel', async () => {
    const { llamadas } = servidor(
      'jefatura_auditoria',
      { [`POST /api/v1/papeles-trabajo/${ID_PAPEL}/revisar`]: { estado: 204 } },
      informe({ estado: 'en_revision', acciones: { ...SIN_ACCIONES, revisarPapeles: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(
      await screen.findByRole('button', { name: /Dar visto bueno: Conciliación/ }),
    );
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST /api/v1/papeles-trabajo/${ID_PAPEL}/revisar`)).toHaveLength(
        1,
      );
    });
    expect(await screen.findByText('Visto bueno registrado.')).toBeInTheDocument();
  });

  it('un papel con visto bueno muestra quién lo dio y ya no se puede quitar', async () => {
    servidor(
      'auditor',
      {},
      informe({
        acciones: { ...SIN_ACCIONES, subirPapeles: true },
        papelesTrabajo: [
          {
            ...PAPEL,
            revisado: true,
            revisadoPor: 'Paola Vega',
            revisadoEn: '2027-03-02T15:00:00.000Z',
          },
        ],
      }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    const papeles = await screen.findByRole('table', { name: 'Papeles de trabajo del informe' });
    expect(within(papeles).getByText(/Paola Vega/)).toBeInTheDocument();
    expect(within(papeles).queryByRole('button', { name: /Quitar/ })).not.toBeInTheDocument();
  });

  it('quita un papel sin visto bueno tras confirmar', async () => {
    const { llamadas } = servidor(
      'auditor',
      { [`DELETE /api/v1/papeles-trabajo/${ID_PAPEL}`]: { estado: 204 } },
      informe({ acciones: { ...SIN_ACCIONES, subirPapeles: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: /Quitar: Conciliación/ }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Quitar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `DELETE /api/v1/papeles-trabajo/${ID_PAPEL}`)).toHaveLength(1);
    });
  });

  it('sube archivos como papeles de trabajo', async () => {
    const { llamadas } = servidor(
      'auditor',
      {
        [`POST ${BASE}/${ID}/papeles-trabajo`]: { estado: 201, cuerpo: { datos: { ids: ['x'] } } },
      },
      informe({ acciones: { ...SIN_ACCIONES, subirPapeles: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    const entrada = await screen.findByLabelText('Subir archivos');
    await userEvent.upload(
      entrada,
      new File(['contenido'], 'muestra.pdf', { type: 'application/pdf' }),
    );
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/${ID}/papeles-trabajo`)).toHaveLength(1);
    });
    expect(await screen.findByText('Papeles de trabajo cargados.')).toBeInTheDocument();
  });

  it('avisa con el texto propio de los papeles si el tipo de archivo no se permite', async () => {
    servidor(
      'auditor',
      { [`POST ${BASE}/${ID}/papeles-trabajo`]: errorApi(422, 'TIPO_ARCHIVO_NO_PERMITIDO') },
      informe({ acciones: { ...SIN_ACCIONES, subirPapeles: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    const entrada = await screen.findByLabelText('Subir archivos');
    await userEvent.upload(
      entrada,
      new File(['MZ'], 'instalador.exe', { type: 'application/octet-stream' }),
      { applyAccept: false },
    );
    expect(
      await screen.findByText('Ese tipo de archivo no está permitido como papel de trabajo.'),
    ).toBeInTheDocument();
  });

  it('agrega un enlace de SharePoint', async () => {
    const { llamadas } = servidor(
      'auditor',
      {
        [`POST ${BASE}/${ID}/papeles-trabajo`]: { estado: 201, cuerpo: { datos: { ids: ['x'] } } },
      },
      informe({ acciones: { ...SIN_ACCIONES, subirPapeles: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar enlace' }));
    const modal = await screen.findByRole('dialog', { name: 'Agregar un enlace' });
    await userEvent.type(within(modal).getByLabelText('Nombre del papel'), 'Muestra de créditos');
    await userEvent.type(
      within(modal).getByLabelText('Dirección del enlace'),
      'https://horizonte.sharepoint.com/sites/auditoria/muestra.xlsx',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Agregar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/${ID}/papeles-trabajo`)[0]?.cuerpo).toEqual({
        nombre: 'Muestra de créditos',
        url: 'https://horizonte.sharepoint.com/sites/auditoria/muestra.xlsx',
      });
    });
  });

  it('registra la reunión de cierre', async () => {
    const { llamadas } = servidor(
      'auditor',
      { [`PUT ${BASE}/${ID}/reunion-cierre`]: { estado: 204 } },
      informe({ acciones: { ...SIN_ACCIONES, registrarReunion: true } }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar reunión' }));
    const modal = await screen.findByRole('dialog', { name: 'Reunión de cierre' });
    await userEvent.type(within(modal).getByLabelText('Fecha de la reunión'), '2027-03-09');
    await userEvent.type(within(modal).getByLabelText('Número de acta'), 'ACTA-014');
    await userEvent.click(
      within(modal).getByLabelText('El área entregó respuesta escrita dentro del plazo'),
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar reunión' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PUT ${BASE}/${ID}/reunion-cierre`)[0]?.cuerpo).toEqual({
        realizadaEl: '2027-03-09',
        numeroActa: 'ACTA-014',
        asistentes: '',
        respuestaEscrita: true,
      });
    });
  });

  it('un informe emitido muestra la distribución con los acuses pendientes', async () => {
    servidor(
      'gerencia',
      {},
      informe({
        estado: 'emitido',
        emitidoEn: '2027-03-10T15:00:00.000Z',
        papelesTrabajo: [],
        distribuciones: [
          { destinatario: 'gerencia', acuseEn: null },
          { destinatario: 'organo_aprobador', acuseEn: '2027-03-11T15:00:00.000Z' },
        ],
      }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    const tabla = await screen.findByRole('table', { name: 'Distribución del informe' });
    expect(within(tabla).getByText('Gerencia')).toBeInTheDocument();
    expect(within(tabla).getByText('Órgano aprobador')).toBeInTheDocument();
    expect(within(tabla).getByText('Pendiente')).toBeInTheDocument();
    expect(
      screen.queryByRole('table', { name: 'Papeles de trabajo del informe' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Emitir informe' })).not.toBeInTheDocument();
  });
});

describe('acuse de recibo y encuesta', () => {
  it('Gerencia confirma la recepción de un informe emitido', async () => {
    const { llamadas } = servidor(
      'gerencia',
      { [`POST ${BASE}/${ID}/acuse`]: { estado: 204 } },
      informe({
        estado: 'emitido',
        papelesTrabajo: [],
        distribuciones: [{ destinatario: 'gerencia', acuseEn: null }],
        acciones: { ...SIN_ACCIONES, darAcuse: true },
      }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar recepción' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/${ID}/acuse`)).toHaveLength(1);
    });
    expect(await screen.findByText('Recepción confirmada.')).toBeInTheDocument();
  });

  it('el equipo de auditoría ve el resultado anónimo de la encuesta', async () => {
    servidor(
      'jefatura_auditoria',
      {},
      informe({
        estado: 'emitido',
        encuesta: {
          total: 2,
          respondidas: 1,
          promedios: { claridad: 5, utilidad: 4, conducta: 4.5 },
          comentarios: ['Muy clara'],
        },
      }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    expect(await screen.findByText('Respondidas: 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('4.5 de 5')).toBeInTheDocument();
    expect(screen.getByText('Muy clara')).toBeInTheDocument();
  });

  it('sin respuestas todavía lo dice', async () => {
    servidor(
      'auditor',
      {},
      informe({
        estado: 'emitido',
        encuesta: { total: 1, respondidas: 0, promedios: null, comentarios: [] },
      }),
    );
    renderizarAplicacion(`/informes/${ID}`);
    expect(await screen.findByText('Todavía no hay respuestas.')).toBeInTheDocument();
  });

  it('el auditado responde la encuesta de su área', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${BASE}/${ID}/encuesta`]: datos([
        { id: 'enc-1', area: 'Gerencia de Negocios', respondida: false },
      ]),
      ['POST /api/v1/encuestas/enc-1/responder']: { estado: 204 },
    });
    renderizarAplicacion(`/informes/${ID}/encuesta`);
    expect(await screen.findByText('Área: Gerencia de Negocios')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }));
    expect(await screen.findByText('Revise los datos ingresados.')).toBeInTheDocument();
    expect(llamadasA(llamadas, 'POST /api/v1/encuestas/enc-1/responder')).toHaveLength(0);

    await userEvent.selectOptions(screen.getByLabelText('Claridad del informe'), '5');
    await userEvent.selectOptions(screen.getByLabelText('Utilidad de las recomendaciones'), '4');
    await userEvent.selectOptions(
      screen.getByLabelText('Trato y conducta del equipo auditor'),
      '5',
    );
    await userEvent.type(screen.getByLabelText('Comentario (opcional)'), 'Muy clara');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar respuestas' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, 'POST /api/v1/encuestas/enc-1/responder')[0]?.cuerpo).toEqual({
        claridad: 5,
        utilidad: 4,
        conducta: 5,
        comentario: 'Muy clara',
      });
    });
  });

  it('una encuesta ya respondida no se vuelve a mostrar como formulario', async () => {
    servidor('auditado', {
      [`GET ${BASE}/${ID}/encuesta`]: datos([
        { id: 'enc-1', area: 'Gerencia de Negocios', respondida: true },
      ]),
    });
    renderizarAplicacion(`/informes/${ID}/encuesta`);
    expect(await screen.findByText('Esta encuesta ya fue respondida.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar respuestas' })).not.toBeInTheDocument();
  });
});
