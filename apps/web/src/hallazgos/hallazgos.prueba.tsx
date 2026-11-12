import type {
  AccionesInforme,
  ClaveRolBase,
  RespuestaDetalleInforme,
  RespuestaResumenHallazgo,
} from '@sigaud/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
  type RespuestaFalsa,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const INFORME = '11111111-1111-4111-8111-111111111111';
const CARGO = '55555555-5555-4555-8555-555555555555';
const datos = (valor: unknown): RespuestaFalsa => ({ cuerpo: { datos: valor } });
const pagina = (filas: unknown[]): RespuestaFalsa => ({
  cuerpo: { datos: filas, pagina: 1, tamanoPagina: 20, total: filas.length },
});

function hallazgo(cambios: Partial<RespuestaResumenHallazgo> = {}): RespuestaResumenHallazgo {
  return {
    id: '66666666-6666-4666-8666-666666666666',
    codigo: 'INF2027-1-1',
    titulo: 'Conciliaciones sin revisar',
    riesgo: 'alto',
    estado: 'en_curso',
    origen: 'INF',
    informe: { id: INFORME, codigo: 'INF2027-1' },
    cargo: { id: CARGO, area: 'Gerencia de Negocios' },
    fechaCompromiso: '2027-03-01',
    porcentajeAvance: 40,
    cantidadReprogramaciones: 0,
    version: 3,
    alerta: 'vencido',
    acciones: { editar: false, eliminar: false },
    ...cambios,
  };
}

const ACCIONES: AccionesInforme = {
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

function informe(cambios: Partial<RespuestaDetalleInforme> = {}): RespuestaDetalleInforme {
  return {
    id: INFORME,
    codigo: 'INF2027-1',
    asunto: 'Revisión de cartera',
    origen: 'INF',
    estado: 'borrador',
    emitidoEn: null,
    version: 1,
    actividad: null,
    dueno: { id: 'u', nombre: 'Andrés Molina' },
    notaDevolucion: null,
    carpetaNas: null,
    cantidadHallazgos: 0,
    papelesTrabajo: [],
    reunionCierre: null,
    distribuciones: [],
    preparacion: {
      papelesRevisados: 0,
      papelesTotal: 0,
      reunionCierre: false,
      listo: false,
      faltantes: ['reunion_cierre'],
    },
    encuesta: null,
    acciones: ACCIONES,
    ...cambios,
  };
}

function servidor(
  rol: ClaveRolBase,
  rutas: Record<string, RespuestaFalsa | ((cuerpo: unknown) => RespuestaFalsa)> = {},
) {
  return instalarServidorFalso({
    [SESION]: respuestaSesion(sesionDe(rol)),
    [`GET /api/v1/informes/${INFORME}`]: datos(informe()),
    [`GET /api/v1/planes/${String(new Date().getFullYear())}/actividades`]: datos([]),
    [`GET /api/v1/cargos`]: datos([{ id: CARGO, area: 'Gerencia de Negocios' }]),
    ...rutas,
  });
}

const llamadasA = (llamadas: { clave: string; cuerpo: unknown }[], clave: string) =>
  llamadas.filter((l) => l.clave === clave);

describe('lista de hallazgos', () => {
  const LISTA = 'GET /api/v1/hallazgos?pagina=1&tamanoPagina=20';
  // Los filtros van antes de la paginación en la dirección.
  const CON_ALERTA = 'GET /api/v1/hallazgos?alerta=vencido&pagina=1&tamanoPagina=20';
  const CON_RIESGO = 'GET /api/v1/hallazgos?riesgo=bajo&pagina=1&tamanoPagina=20';

  it('muestra cada hallazgo con su riesgo, estado y alerta', async () => {
    servidor('jefatura_auditoria', {
      [LISTA]: pagina([
        hallazgo(),
        hallazgo({
          id: '77777777-7777-4777-8777-777777777777',
          codigo: 'INF2027-1-2',
          titulo: 'Sin respaldo de claves',
          riesgo: 'bajo',
          estado: 'esperando_respuesta',
          fechaCompromiso: null,
          alerta: 'sin_plan',
        }),
      ]),
    });
    renderizarAplicacion('/hallazgos');
    const tabla = await screen.findByRole('table', { name: 'Hallazgos' });
    const fila = within(tabla).getByText('INF2027-1-1').closest('tr') as HTMLElement;
    expect(within(fila).getByText('Alto')).toBeInTheDocument();
    expect(within(fila).getByText('En curso')).toBeInTheDocument();
    expect(within(fila).getByText('Vencido')).toBeInTheDocument();
    expect(within(fila).getByText('40 %')).toBeInTheDocument();
    expect(within(fila).getByRole('link', { name: 'INF2027-1' })).toHaveAttribute(
      'href',
      `/informes/${INFORME}`,
    );
    const sinPlan = within(tabla).getByText('INF2027-1-2').closest('tr') as HTMLElement;
    expect(within(sinPlan).getByText('Sin plan')).toBeInTheDocument();
  });

  it('filtra por alerta y la exportación respeta el mismo filtro', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [LISTA]: pagina([hallazgo()]),
      [CON_ALERTA]: pagina([hallazgo()]),
    });
    renderizarAplicacion('/hallazgos');
    await screen.findByRole('table', { name: 'Hallazgos' });
    expect(screen.getByRole('link', { name: /Exportar a Excel/ })).toHaveAttribute(
      'href',
      '/api/v1/hallazgos?formato=csv',
    );
    await userEvent.selectOptions(screen.getByLabelText('Alerta'), 'vencido');
    await waitFor(() => {
      expect(llamadasA(llamadas, CON_ALERTA)).toHaveLength(1);
    });
    expect(screen.getByRole('link', { name: /Exportar a Excel/ })).toHaveAttribute(
      'href',
      '/api/v1/hallazgos?alerta=vencido&formato=csv',
    );
  });

  it('sin resultados explica que el filtro no coincide', async () => {
    servidor('auditor', {
      [LISTA]: pagina([hallazgo()]),
      [CON_RIESGO]: pagina([]),
    });
    renderizarAplicacion('/hallazgos');
    await screen.findByRole('table', { name: 'Hallazgos' });
    await userEvent.selectOptions(screen.getByLabelText('Riesgo'), 'bajo');
    expect(await screen.findByText('Ningún hallazgo coincide con el filtro.')).toBeInTheDocument();
  });
});

describe('hallazgos de un informe', () => {
  const DEL_INFORME = `GET /api/v1/hallazgos?informeId=${INFORME}&tamanoPagina=100`;
  const conAcciones = { ...ACCIONES, cargarHallazgos: true };

  it('el dueño agrega un hallazgo y se arma el cuerpo completo', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET /api/v1/informes/${INFORME}`]: datos(informe({ acciones: conAcciones })),
      [DEL_INFORME]: pagina([]),
      ['POST /api/v1/hallazgos']: {
        estado: 201,
        cuerpo: { datos: { id: 'nuevo', codigo: 'INF2027-1-1' } },
      },
    });
    renderizarAplicacion(`/informes/${INFORME}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo hallazgo' });

    await userEvent.click(within(modal).getByRole('button', { name: 'Agregar hallazgo' }));
    expect(await within(modal).findByText('Revise los datos ingresados.')).toBeInTheDocument();
    expect(llamadasA(llamadas, 'POST /api/v1/hallazgos')).toHaveLength(0);

    await userEvent.type(within(modal).getByLabelText('Título'), 'Conciliaciones sin revisar');
    await userEvent.type(
      within(modal).getByLabelText('Condición (qué se encontró)'),
      'Tres meses sin revisión',
    );
    await userEvent.selectOptions(within(modal).getByLabelText('Nivel de riesgo'), 'alto');
    await userEvent.selectOptions(within(modal).getByLabelText('Área responsable'), CARGO);
    await userEvent.type(
      within(modal).getByLabelText('Entregable esperado'),
      'Conciliaciones firmadas',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Agregar hallazgo' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, 'POST /api/v1/hallazgos')[0]?.cuerpo).toEqual({
        informeId: INFORME,
        titulo: 'Conciliaciones sin revisar',
        condicion: 'Tres meses sin revisión',
        criterio: '',
        causaRaiz: '',
        recomendacion: '',
        riesgo: 'alto',
        cargoId: CARGO,
        entregable: 'Conciliaciones firmadas',
      });
    });
    expect(await screen.findByText('Hallazgo INF2027-1-1 agregado.')).toBeInTheDocument();
  });

  it('quien no es dueño ve los hallazgos pero no puede agregar ni editar', async () => {
    servidor('auditor', {
      [DEL_INFORME]: pagina([hallazgo()]),
    });
    renderizarAplicacion(`/informes/${INFORME}`);
    const tabla = await screen.findByRole('table', { name: 'Hallazgos del informe' });
    expect(within(tabla).getByText('INF2027-1-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar hallazgo' })).not.toBeInTheDocument();
    expect(within(tabla).queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
  });

  it('edita un hallazgo cargando primero su detalle y envía la versión', async () => {
    const propio = hallazgo({
      estado: 'esperando_respuesta',
      alerta: 'sin_plan',
      acciones: { editar: true, eliminar: true },
    });
    const { llamadas } = servidor('auditor', {
      [DEL_INFORME]: pagina([propio]),
      [`GET /api/v1/hallazgos/${propio.id}`]: datos({
        ...propio,
        condicion: 'Tres meses sin revisión',
        criterio: '',
        causaRaiz: '',
        recomendacion: '',
        entregable: { descripcion: 'Conciliaciones firmadas' },
      }),
      [`PATCH /api/v1/hallazgos/${propio.id}`]: { estado: 204 },
    });
    renderizarAplicacion(`/informes/${INFORME}`);
    await userEvent.click(await screen.findByRole('button', { name: /Editar: INF2027-1-1/ }));
    const modal = await screen.findByRole('dialog', { name: 'Editar el hallazgo INF2027-1-1' });
    const titulo = await within(modal).findByLabelText('Título');
    expect(titulo).toHaveValue('Conciliaciones sin revisar');
    await userEvent.clear(titulo);
    await userEvent.type(titulo, 'Título corregido');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH /api/v1/hallazgos/${propio.id}`)[0]?.cuerpo).toMatchObject({
        titulo: 'Título corregido',
        version: 3,
        cargoId: CARGO,
      });
    });
  });

  it('elimina un hallazgo pidiendo el motivo', async () => {
    const propio = hallazgo({ acciones: { editar: true, eliminar: true } });
    const { llamadas } = servidor('auditor', {
      [DEL_INFORME]: pagina([propio]),
      [`DELETE /api/v1/hallazgos/${propio.id}`]: { estado: 204 },
    });
    renderizarAplicacion(`/informes/${INFORME}`);
    await userEvent.click(await screen.findByRole('button', { name: /Eliminar: INF2027-1-1/ }));
    const modal = await screen.findByRole('dialog', { name: 'Eliminar el hallazgo' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Eliminar' }));
    expect((await within(modal).findAllByText(/motivo/i)).length).toBeGreaterThan(1);
    expect(llamadasA(llamadas, `DELETE /api/v1/hallazgos/${propio.id}`)).toHaveLength(0);

    await userEvent.type(within(modal).getByLabelText('Motivo'), 'Se cargó por error');
    await userEvent.click(within(modal).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `DELETE /api/v1/hallazgos/${propio.id}`)[0]?.cuerpo).toEqual({
        motivo: 'Se cargó por error',
      });
    });
  });
});
