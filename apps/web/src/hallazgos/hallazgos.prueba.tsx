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
  errorApi,
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
  type RespuestaFalsa,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

/** Abre una pestaña de la ficha de hallazgo (Radix las monta solo cuando están activas). */
async function irAPestana(nombre: string): Promise<void> {
  await userEvent.click(await screen.findByRole('tab', { name: nombre }));
}

const SESION = 'GET /api/v1/autenticacion/sesion';
const INFORME = '11111111-1111-4111-8111-111111111111';
const CARGO = '55555555-5555-4555-8555-555555555555';
const datos = (valor: unknown): RespuestaFalsa => ({ cuerpo: { datos: valor } });
const pagina = (filas: unknown[]): RespuestaFalsa => ({
  cuerpo: { datos: filas, pagina: 1, tamanoPagina: 20, total: filas.length },
});

const SIN_ACCIONES = {
  editar: false,
  eliminar: false,
  responder: false,
  revisarPlan: false,
  decidirDiscrepancia: false,
  decidirRiesgo: false,
  tomarConocimiento: false,
  gestionarEvidencias: false,
  registrarVerificacion: false,
  solicitarReprogramacion: false,
  decidirReprogramacion: false,
  validarEvidencias: false,
  aprobarCierre: false,
  reabrir: false,
  enviarEvidencias: false,
  retirarEnvio: false,
};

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
    acciones: SIN_ACCIONES,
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
    [`GET /api/v1/cargos`]: datos([
      { id: CARGO, area: 'Gerencia de Negocios', recibeHallazgos: true },
    ]),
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
    expect(within(sinPlan).getByText('Sin plan de acción')).toBeInTheDocument();
  });

  it('filtra por alerta y la exportación respeta el mismo filtro', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [LISTA]: pagina([hallazgo()]),
      [CON_ALERTA]: pagina([hallazgo()]),
    });
    renderizarAplicacion('/hallazgos');
    await screen.findByRole('table', { name: 'Hallazgos' });
    expect(screen.getByRole('link', { name: /Exportar a CSV/ })).toHaveAttribute(
      'href',
      '/api/v1/hallazgos?formato=csv',
    );
    await userEvent.selectOptions(screen.getByLabelText('Alerta'), 'vencido');
    await waitFor(() => {
      expect(llamadasA(llamadas, CON_ALERTA)).toHaveLength(1);
    });
    expect(screen.getByRole('link', { name: /Exportar a CSV/ })).toHaveAttribute(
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
    expect(await within(modal).findByText(/Revise los datos ingresados/)).toBeInTheDocument();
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
      acciones: { ...SIN_ACCIONES, editar: true, eliminar: true },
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
    const propio = hallazgo({ acciones: { ...SIN_ACCIONES, editar: true, eliminar: true } });
    const { llamadas } = servidor('auditor', {
      [DEL_INFORME]: pagina([propio]),
      [`DELETE /api/v1/hallazgos/${propio.id}`]: { estado: 204 },
    });
    renderizarAplicacion(`/informes/${INFORME}`);
    await userEvent.click(await screen.findByRole('button', { name: /Eliminar: INF2027-1-1/ }));
    const modal = await screen.findByRole('dialog', { name: 'Eliminar Hallazgo' });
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

describe('detalle del hallazgo y respuesta del área', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;

  function detalleDe(cambios: object = {}) {
    return {
      ...hallazgo({ estado: 'esperando_respuesta', alerta: 'sin_plan', fechaCompromiso: null }),
      condicion: 'Tres meses sin revisión',
      criterio: 'Política de tesorería',
      causaRaiz: '',
      recomendacion: 'Asignar un revisor',
      levantadoPor: 'Andrés Molina',
      fechaCompromisoOriginal: null,
      cerradoEl: null,
      reincidenciaDe: null,
      plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
      proximaReprogramacion: 'auditor',
      planAccion: null,
      riesgoAsumido: null,
      entregable: {
        descripcion: 'Conciliaciones firmadas',
        estado: 'en_preparacion',
        evidencias: [],
      },
      verificacionPosterior: null,
      reprogramaciones: [],
      eventos: [
        {
          id: '1',
          tipo: 'creado',
          nombreActor: 'Andrés Molina',
          ocurridoEn: '2027-03-01T15:00:00.000Z',
          datos: {},
        },
      ],
      ...cambios,
    };
  }

  const planDe = (cambios: object) => ({
    postura: 'acepta',
    estado: 'pendiente_auditor',
    accion: 'Revisar cada mes',
    ejecutor: 'Contador General',
    fechaPropuesta: '2027-08-01',
    excedePlazo: false,
    argumento: null,
    notaRevision: null,
    ...cambios,
  });

  it('muestra los datos, el plazo máximo y el historial', async () => {
    servidor('auditor', { [`GET ${RUTA}`]: datos(detalleDe()) });
    renderizarAplicacion(`/hallazgos/${ID}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'INF2027-1-1' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Tres meses sin revisión')).toBeInTheDocument();
    expect(screen.getByText('Conciliaciones firmadas')).toBeInTheDocument();
    expect(screen.getByText(/90 días desde hoy · hasta el/)).toBeInTheDocument();
    await irAPestana('Plan y seguimiento');
    expect(screen.getByText('El área todavía no respondió.')).toBeInTheDocument();
    await irAPestana('Historial');
    expect(screen.getByText('Hallazgo creado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Responder al hallazgo' })).not.toBeInTheDocument();
  });

  it('el área acepta con un plan: ve el plazo máximo y se arma la respuesta', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, responder: true } })),
      [`POST ${RUTA}/respuesta`]: {
        cuerpo: { datos: { requiereJefatura: false, fechaLimite: '2027-06-08' } },
      },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Responder al hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: 'Responder Hallazgo INF2027-1-1' });
    await userEvent.selectOptions(
      within(modal).getByLabelText('¿Cómo responde el área?'),
      'acepta',
    );
    expect(within(modal).getByText(/Plazo máximo para este riesgo: 90 días/)).toBeInTheDocument();

    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar respuesta' }));
    expect(await within(modal).findByText(/Revise los datos ingresados/)).toBeInTheDocument();
    expect(llamadasA(llamadas, `POST ${RUTA}/respuesta`)).toHaveLength(0);

    await userEvent.type(within(modal).getByLabelText('Acción que se tomará'), 'Revisar cada mes');
    await userEvent.type(within(modal).getByLabelText('Quién la ejecuta'), 'Contador General');
    await userEvent.type(
      within(modal).getByLabelText('Fecha propuesta de cumplimiento'),
      '2027-05-01',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar respuesta' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/respuesta`)[0]?.cuerpo).toEqual({
        postura: 'acepta',
        accion: 'Revisar cada mes',
        ejecutor: 'Contador General',
        fechaPropuesta: '2027-05-01',
      });
    });
    expect(await screen.findByText('Respuesta enviada.')).toBeInTheDocument();
  });

  it('avisa que la Jefatura también aprueba cuando la fecha excede el plazo', async () => {
    servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, responder: true } })),
      [`POST ${RUTA}/respuesta`]: {
        cuerpo: { datos: { requiereJefatura: true, fechaLimite: '2027-06-08' } },
      },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Responder al hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: /Responder Hallazgo/ });
    await userEvent.selectOptions(
      within(modal).getByLabelText('¿Cómo responde el área?'),
      'acepta',
    );
    await userEvent.type(within(modal).getByLabelText('Acción que se tomará'), 'Revisar');
    await userEvent.type(within(modal).getByLabelText('Quién la ejecuta'), 'Contador');
    await userEvent.type(
      within(modal).getByLabelText('Fecha propuesta de cumplimiento'),
      '2027-08-01',
    );
    expect(
      within(modal).getByText(
        'La fecha propuesta supera el plazo máximo: la aprobará también la Jefatura.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar respuesta' }));
    expect(
      await screen.findByText(
        /Como la fecha excede el plazo máximo, también la aprobará la Jefatura/,
      ),
    ).toBeInTheDocument();
  });

  it('el área puede discrepar', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, responder: true } })),
      [`POST ${RUTA}/respuesta`]: {
        cuerpo: { datos: { requiereJefatura: false, fechaLimite: null } },
      },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Responder al hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: /Responder Hallazgo/ });
    await userEvent.selectOptions(
      within(modal).getByLabelText('¿Cómo responde el área?'),
      'discrepa',
    );
    await userEvent.type(
      within(modal).getByLabelText('Argumento de la discrepancia'),
      'Sí se revisan',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar respuesta' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/respuesta`)[0]?.cuerpo).toEqual({
        postura: 'discrepa',
        argumento: 'Sí se revisan',
      });
    });
  });

  it('el área puede proponer asumir el riesgo', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, responder: true } })),
      [`POST ${RUTA}/respuesta`]: {
        cuerpo: { datos: { requiereJefatura: false, fechaLimite: null } },
      },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Responder al hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: /Responder Hallazgo/ });
    await userEvent.selectOptions(
      within(modal).getByLabelText('¿Cómo responde el área?'),
      'asume_riesgo',
    );
    await userEvent.type(
      within(modal).getByLabelText('Justificación para asumir el riesgo'),
      'Cuesta más corregirlo',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar respuesta' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/respuesta`)[0]?.cuerpo).toEqual({
        postura: 'asume_riesgo',
        justificacion: 'Cuesta más corregirlo',
      });
    });
  });

  it('el auditor dueño aprueba el plan tras confirmar', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'plan_por_aprobar_auditor',
          acciones: { ...SIN_ACCIONES, revisarPlan: true },
          planAccion: planDe({ excedePlazo: true }),
        }),
      ),
      [`POST ${RUTA}/plan-accion/aprobar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Revisar cada mes')).toBeInTheDocument();
    expect(screen.getByText(/además del auditor, aprueba la Jefatura/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar el plan' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aprobar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/plan-accion/aprobar`)).toHaveLength(1);
    });
  });

  it('devolver el plan exige la observación', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'plan_por_aprobar_auditor',
          acciones: { ...SIN_ACCIONES, revisarPlan: true },
        }),
      ),
      [`POST ${RUTA}/plan-accion/devolver`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Devolver el plan' }));
    const modal = await screen.findByRole('dialog', { name: 'Devolver Plan' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    expect(llamadasA(llamadas, `POST ${RUTA}/plan-accion/devolver`)).toHaveLength(0);
    await userEvent.type(within(modal).getByLabelText('Observación'), 'Falta el responsable');
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/plan-accion/devolver`)[0]?.cuerpo).toEqual({
        nota: 'Falta el responsable',
      });
    });
  });

  it('ante una discrepancia el auditor mantiene el hallazgo o acepta el descargo', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'discrepancia',
          acciones: { ...SIN_ACCIONES, decidirDiscrepancia: true },
          planAccion: planDe({
            postura: 'discrepa',
            estado: 'discrepancia_abierta',
            accion: null,
            ejecutor: null,
            fechaPropuesta: null,
            argumento: 'Sí se revisan',
          }),
        }),
      ),
      [`POST ${RUTA}/discrepancia/aceptar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Sí se revisan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mantener el hallazgo' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Aceptar el descargo' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aceptar el descargo' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/discrepancia/aceptar`)).toHaveLength(1);
    });
  });

  it('un plan devuelto muestra la observación al área', async () => {
    servidor('auditado', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'plan_devuelto',
          acciones: { ...SIN_ACCIONES, responder: true },
          planAccion: planDe({ estado: 'devuelto', notaRevision: 'Precise el responsable' }),
        }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    expect(await screen.findByText('Precise el responsable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Responder al hallazgo' })).toBeInTheDocument();
  });
});

describe('riesgo asumido: Gerencia y órgano aprobador', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;
  const riesgo = (cambios: object = {}) => ({
    estado: 'pendiente_gerencia',
    justificacion: 'El costo de corregirlo supera el riesgo',
    motivoRechazo: null,
    actaOrgano: null,
    decididoEn: null,
    conocidoEn: null,
    ...cambios,
  });
  const detalleDe = (cambios: object) => ({
    ...hallazgo({ estado: 'riesgo_por_aprobar_gerencia', alerta: null, fechaCompromiso: null }),
    condicion: 'x',
    criterio: '',
    causaRaiz: '',
    recomendacion: '',
    levantadoPor: 'Andrés Molina',
    fechaCompromisoOriginal: null,
    cerradoEl: null,
    reincidenciaDe: null,
    plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
    planAccion: null,
    riesgoAsumido: riesgo(),
    entregable: null,
    reprogramaciones: [],
    eventos: [],
    ...cambios,
  });

  it('la Gerencia ve la justificación y aprueba el riesgo tras confirmar', async () => {
    const { llamadas } = servidor('gerencia', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, decidirRiesgo: true } })),
      [`POST ${RUTA}/riesgo-asumido/aprobar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('El costo de corregirlo supera el riesgo')).toBeInTheDocument();
    expect(screen.getByText('Por aprobar por la Gerencia')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar el riesgo asumido' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aprobar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/riesgo-asumido/aprobar`)).toHaveLength(1);
    });
    expect(await screen.findByText('Riesgo asumido aprobado.')).toBeInTheDocument();
  });

  it('rechazar exige el motivo', async () => {
    const { llamadas } = servidor('gerencia', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, decidirRiesgo: true } })),
      [`POST ${RUTA}/riesgo-asumido/rechazar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
    const modal = await screen.findByRole('dialog', { name: 'Rechazar Riesgo Asumido' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Rechazar' }));
    expect(llamadasA(llamadas, `POST ${RUTA}/riesgo-asumido/rechazar`)).toHaveLength(0);
    await userEvent.type(within(modal).getByLabelText('Motivo'), 'Es un riesgo alto');
    await userEvent.click(within(modal).getByRole('button', { name: 'Rechazar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/riesgo-asumido/rechazar`)[0]?.cuerpo).toEqual({
        motivo: 'Es un riesgo alto',
      });
    });
  });

  it('el órgano aprobador registra el acta de conocimiento', async () => {
    const { llamadas } = servidor('organo_aprobador', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'riesgo_asumido',
          riesgoAsumido: riesgo({ estado: 'aprobado' }),
          acciones: { ...SIN_ACCIONES, tomarConocimiento: true },
        }),
      ),
      [`POST ${RUTA}/riesgo-asumido/tomar-conocimiento`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Registrar acta de conocimiento' }),
    );
    const modal = await screen.findByRole('dialog', {
      name: 'Registrar Conocimiento Riesgo',
    });
    await userEvent.type(within(modal).getByLabelText('Número de acta'), 'CV-014-2027');
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST ${RUTA}/riesgo-asumido/tomar-conocimiento`)[0]?.cuerpo,
      ).toEqual({ acta: 'CV-014-2027' });
    });
  });

  it('un riesgo rechazado muestra el motivo y uno conocido, el acta', async () => {
    servidor('auditado', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'plan_devuelto',
          riesgoAsumido: riesgo({ estado: 'rechazado', motivoRechazo: 'Es un riesgo alto' }),
        }),
      ),
    });
    const { unmount } = renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Es un riesgo alto')).toBeInTheDocument();
    expect(screen.getByText('Rechazado')).toBeInTheDocument();
    unmount();
    reiniciarEntorno();

    servidor('organo_aprobador', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'riesgo_asumido',
          riesgoAsumido: riesgo({ estado: 'conocido', actaOrgano: 'CV-014-2027' }),
        }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('CV-014-2027')).toBeInTheDocument();
    expect(screen.getByText('Conocido por el órgano aprobador')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Registrar acta de conocimiento' }),
    ).not.toBeInTheDocument();
  });
});

describe('avance y evidencias del área', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;
  const ID_EVIDENCIA = '88888888-8888-4888-8888-888888888888';

  const evidencia = (cambios: object = {}) => ({
    id: ID_EVIDENCIA,
    nombre: 'politica.pdf',
    tipo: 'nas',
    version: 2,
    sha256: 'ab'.repeat(32),
    tamanoBytes: 20480,
    url: null,
    archivoId: '99999999-9999-4999-8999-999999999999',
    subidoEn: '2027-03-12T15:00:00.000Z',
    ...cambios,
  });

  function detalleDe(cambios: object = {}, evidencias: object[] = [evidencia()]) {
    return {
      ...hallazgo({ estado: 'en_curso', porcentajeAvance: 40 }),
      condicion: 'x',
      criterio: '',
      causaRaiz: '',
      recomendacion: '',
      levantadoPor: 'Andrés Molina',
      fechaCompromisoOriginal: '2027-05-01',
      cerradoEl: null,
      reincidenciaDe: null,
      plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
      planAccion: {
        postura: 'acepta',
        estado: 'aprobado',
        accion: 'Revisar',
        ejecutor: 'Contador',
        fechaPropuesta: '2027-05-01',
        excedePlazo: false,
        argumento: null,
        notaRevision: null,
      },
      riesgoAsumido: null,
      entregable: {
        descripcion: 'Conciliaciones firmadas',
        estado: 'en_preparacion',
        notaDevolucion: null,
        evidencias,
      },
      reprogramaciones: [],
      eventos: [],
      acciones: {
        ...SIN_ACCIONES,
        gestionarEvidencias: true,
        enviarEvidencias: true,
      },
      ...cambios,
    };
  }

  it('muestra las evidencias con su versión y su huella, y el enlace para abrirlas', async () => {
    servidor('auditado', { [`GET ${RUTA}`]: datos(detalleDe()) });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const tabla = await screen.findByRole('table', { name: 'Evidencias del hallazgo' });
    expect(within(tabla).getByText('politica.pdf')).toBeInTheDocument();
    expect(within(tabla).getByText('v2')).toBeInTheDocument();
    expect(within(tabla).getByText('20 KB')).toBeInTheDocument();
    expect(within(tabla).getByText(/^abababababab…/)).toBeInTheDocument();
    expect(within(tabla).getByRole('link', { name: /Abrir: politica.pdf v2/ })).toHaveAttribute(
      'href',
      `/api/v1/evidencias/${ID_EVIDENCIA}/abrir`,
    );
    expect(screen.getByText('En preparación')).toBeInTheDocument();
  });

  it('sube archivos como evidencias', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`POST ${RUTA}/evidencias`]: { estado: 201, cuerpo: { datos: { evidencias: [] } } },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const entrada = await screen.findByLabelText('Subir archivos');
    await userEvent.upload(
      entrada,
      new File(['contenido'], 'acta.pdf', { type: 'application/pdf' }),
    );
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/evidencias`)).toHaveLength(1);
    });
    expect(await screen.findByText('Evidencias cargadas.')).toBeInTheDocument();
  });

  it('avisa con el texto propio de las evidencias si el tipo no se permite', async () => {
    servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`POST ${RUTA}/evidencias`]: errorApi(422, 'TIPO_ARCHIVO_NO_PERMITIDO'),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const entrada = await screen.findByLabelText('Subir archivos');
    await userEvent.upload(entrada, new File(['MZ'], 'virus.exe'), { applyAccept: false });
    expect(
      await screen.findByText('Ese tipo de archivo no está permitido como evidencia.'),
    ).toBeInTheDocument();
  });

  it('agrega un enlace de SharePoint', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`POST ${RUTA}/evidencias`]: { estado: 201, cuerpo: { datos: { evidencias: [] } } },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar enlace' }));
    const modal = await screen.findByRole('dialog', { name: 'Agregar Enlace' });
    await userEvent.type(within(modal).getByLabelText('Nombre Evidencia'), 'Matriz');
    await userEvent.type(
      within(modal).getByLabelText('Dirección del enlace'),
      'https://horizonte.sharepoint.com/matriz.xlsx',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Agregar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/evidencias`)[0]?.cuerpo).toEqual({
        nombre: 'Matriz',
        url: 'https://horizonte.sharepoint.com/matriz.xlsx',
      });
    });
  });

  it('guarda el avance validando el porcentaje', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`PATCH ${RUTA}/avance`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const campo = await screen.findByLabelText('Avance (%)');
    expect(campo).toHaveValue(40);
    await userEvent.clear(campo);
    await userEvent.type(campo, '150');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar avance' }));
    expect(llamadasA(llamadas, `PATCH ${RUTA}/avance`)).toHaveLength(0);
    await userEvent.clear(campo);
    await userEvent.type(campo, '75');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar avance' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${RUTA}/avance`)[0]?.cuerpo).toEqual({
        porcentajeAvance: 75,
      });
    });
  });

  it('quita una evidencia tras confirmar', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`DELETE /api/v1/evidencias/${ID_EVIDENCIA}`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: /Quitar: politica.pdf v2/ }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Quitar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `DELETE /api/v1/evidencias/${ID_EVIDENCIA}`)).toHaveLength(1);
    });
  });

  it('envía las evidencias a revisión tras confirmar, y no sin evidencias', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`POST ${RUTA}/evidencias/enviar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar a revisión' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar a revisión' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/evidencias/enviar`)).toHaveLength(1);
    });
  });

  it('sin evidencias el botón de enviar está deshabilitado', async () => {
    servidor('auditado', { [`GET ${RUTA}`]: datos(detalleDe({}, [])) });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Todavía no hay evidencias.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar a revisión' })).toBeDisabled();
  });

  it('enviado a revisión, solo se puede retirar el envío', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'evidencia_por_validar_auditor',
          entregable: {
            descripcion: 'Conciliaciones firmadas',
            estado: 'enviado',
            notaDevolucion: null,
            evidencias: [evidencia()],
          },
          acciones: { ...SIN_ACCIONES, retirarEnvio: true },
        }),
      ),
      [`POST ${RUTA}/evidencias/retirar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Enviado a revisión')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Subir archivos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quitar:/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retirar el envío' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Retirar el envío' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/evidencias/retirar`)).toHaveLength(1);
    });
  });

  it('el auditor ve las evidencias y la observación de una devolución, sin acciones del área', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          entregable: {
            descripcion: 'Conciliaciones firmadas',
            estado: 'devuelto',
            notaDevolucion: 'Falta la firma del contador',
            evidencias: [evidencia()],
          },
          acciones: SIN_ACCIONES,
        }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Falta la firma del contador')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Subir archivos' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Avance (%)')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir: politica.pdf/ })).toBeInTheDocument();
  });
});

describe('revisión de evidencias y cierre', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;

  const detalleDe = (cambios: object = {}) => ({
    ...hallazgo({ estado: 'evidencia_por_validar_auditor', porcentajeAvance: 80 }),
    condicion: 'x',
    criterio: '',
    causaRaiz: '',
    recomendacion: '',
    levantadoPor: 'Andrés Molina',
    fechaCompromisoOriginal: '2027-05-01',
    cerradoEl: null,
    reincidenciaDe: null,
    plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
    proximaReprogramacion: 'auditor',
    planAccion: {
      postura: 'acepta',
      estado: 'aprobado',
      accion: 'Revisar',
      ejecutor: 'Contador',
      fechaPropuesta: '2027-05-01',
      excedePlazo: false,
      argumento: null,
      notaRevision: null,
    },
    riesgoAsumido: null,
    entregable: {
      descripcion: 'Conciliaciones firmadas',
      estado: 'enviado',
      notaDevolucion: null,
      evidencias: [],
    },
    verificacionPosterior: null,
    reprogramaciones: [],
    eventos: [],
    ...cambios,
  });

  it('el auditor dueño valida las evidencias tras confirmar', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, validarEvidencias: true } })),
      [`POST ${RUTA}/evidencias/validar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Validar las evidencias' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Validar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/evidencias/validar`)).toHaveLength(1);
    });
    expect(await screen.findByText('Evidencias validadas.')).toBeInTheDocument();
  });

  it('devolver las evidencias exige la observación', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, validarEvidencias: true } })),
      [`POST ${RUTA}/evidencias/devolver`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Devolver las evidencias' }));
    const modal = await screen.findByRole('dialog', { name: 'Devolver Evidencias' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    expect(llamadasA(llamadas, `POST ${RUTA}/evidencias/devolver`)).toHaveLength(0);
    await userEvent.type(within(modal).getByLabelText('Observación'), 'Falta la firma');
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/evidencias/devolver`)[0]?.cuerpo).toEqual({
        nota: 'Falta la firma',
      });
    });
  });

  it('la Jefatura aprueba el cierre de un hallazgo de riesgo alto', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'evidencia_por_aprobar_jefatura',
          acciones: { ...SIN_ACCIONES, aprobarCierre: true },
        }),
      ),
      [`POST ${RUTA}/cierre/aprobar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    expect(
      screen.queryByRole('button', { name: 'Validar las evidencias' }),
    ).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar el cierre' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aprobar el cierre' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/cierre/aprobar`)).toHaveLength(1);
    });
  });

  it('la Jefatura puede devolver el cierre con una observación', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'evidencia_por_aprobar_jefatura',
          acciones: { ...SIN_ACCIONES, aprobarCierre: true },
        }),
      ),
      [`POST ${RUTA}/cierre/devolver`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Devolver el cierre' }));
    const modal = await screen.findByRole('dialog', { name: 'Devolver Cierre' });
    await userEvent.type(within(modal).getByLabelText('Observación'), 'Falta el acta');
    await userEvent.click(within(modal).getByRole('button', { name: 'Devolver' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/cierre/devolver`)[0]?.cuerpo).toEqual({
        nota: 'Falta el acta',
      });
    });
  });

  it('un hallazgo cerrado muestra su verificación posterior y el dueño puede reabrirlo', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          estado: 'completado',
          alerta: 'cerrado',
          cerradoEl: '2027-03-10',
          porcentajeAvance: 100,
          verificacionPosterior: { venceEl: '2027-09-06', resultado: null, nota: null },
          acciones: { ...SIN_ACCIONES, reabrir: true },
        }),
      ),
      [`POST ${RUTA}/reabrir`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText(/Vence el .*2027/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reabrir el hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: 'Reabrir Hallazgo' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Reabrir' }));
    expect(llamadasA(llamadas, `POST ${RUTA}/reabrir`)).toHaveLength(0);
    await userEvent.type(within(modal).getByLabelText('Motivo'), 'Se cerró por error');
    await userEvent.click(within(modal).getByRole('button', { name: 'Reabrir' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/reabrir`)[0]?.cuerpo).toEqual({
        motivo: 'Se cerró por error',
      });
    });
  });

  it('quien no revisa no ve las acciones del cierre', async () => {
    servidor('gerencia', { [`GET ${RUTA}`]: datos(detalleDe()) });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'INF2027-1-1' });
    for (const nombre of [
      'Validar las evidencias',
      'Aprobar el cierre',
      'Reabrir el hallazgo',
      'Devolver las evidencias',
    ]) {
      expect(screen.queryByRole('button', { name: nombre })).not.toBeInTheDocument();
    }
  });
});

describe('reprogramación escalonada', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;
  const ID_SOLICITUD = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  const reprogramacion = (cambios: object = {}) => ({
    id: ID_SOLICITUD,
    fechaOrigen: '2027-05-01',
    fechaNueva: '2027-06-01',
    motivo: 'Cambió el proveedor',
    nivel: 'auditor',
    estado: 'pendiente',
    notaDecision: null,
    ...cambios,
  });

  const detalleDe = (cambios: object = {}) => ({
    ...hallazgo({ estado: 'en_curso', porcentajeAvance: 40 }),
    condicion: 'x',
    criterio: '',
    causaRaiz: '',
    recomendacion: '',
    levantadoPor: 'Andrés Molina',
    fechaCompromisoOriginal: '2027-05-01',
    cerradoEl: null,
    reincidenciaDe: null,
    plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
    proximaReprogramacion: 'auditor',
    planAccion: {
      postura: 'acepta',
      estado: 'aprobado',
      accion: 'Revisar',
      ejecutor: 'Contador',
      fechaPropuesta: '2027-05-01',
      excedePlazo: false,
      argumento: null,
      notaRevision: null,
    },
    riesgoAsumido: null,
    entregable: null,
    verificacionPosterior: null,
    reprogramaciones: [],
    eventos: [],
    ...cambios,
  });

  it('muestra el historial con la fecha anterior, la justificación y quién aprueba', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          cantidadReprogramaciones: 1,
          proximaReprogramacion: 'jefatura',
          reprogramaciones: [reprogramacion({ estado: 'aprobada', notaDecision: 'De acuerdo' })],
        }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const tabla = await screen.findByRole('table', { name: 'Reprogramaciones del hallazgo' });
    expect(within(tabla).getByText('Cambió el proveedor')).toBeInTheDocument();
    expect(within(tabla).getByText('El auditor dueño')).toBeInTheDocument();
    expect(within(tabla).getByText('Aprobada')).toBeInTheDocument();
    expect(within(tabla).getByText(/Nota de la decisión: De acuerdo/)).toBeInTheDocument();
    expect(screen.getByText(/La fecha compromiso original se conserva/)).toBeInTheDocument();
    expect(
      screen.getByText('La próxima reprogramación la aprobará: La Jefatura.'),
    ).toBeInTheDocument();
  });

  it('el área solicita una fecha nueva y se le dice quién la aprobará', async () => {
    const { llamadas } = servidor('auditado', {
      [`GET ${RUTA}`]: datos(
        detalleDe({ acciones: { ...SIN_ACCIONES, solicitarReprogramacion: true } }),
      ),
      [`POST ${RUTA}/reprogramaciones`]: { cuerpo: { datos: { nivel: 'auditor' } } },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Solicitar reprogramación' }));
    const modal = await screen.findByRole('dialog', { name: 'Solicitar Reprogramación' });
    expect(within(modal).getByText(/La aprobará: El auditor dueño/)).toBeInTheDocument();

    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar solicitud' }));
    expect(await within(modal).findByText(/Revise los datos ingresados/)).toBeInTheDocument();
    expect(llamadasA(llamadas, `POST ${RUTA}/reprogramaciones`)).toHaveLength(0);

    await userEvent.type(within(modal).getByLabelText('Fecha compromiso nueva'), '2027-06-01');
    await userEvent.type(within(modal).getByLabelText('Justificación'), 'Cambió el proveedor');
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar solicitud' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/reprogramaciones`)[0]?.cuerpo).toEqual({
        fechaNueva: '2027-06-01',
        motivo: 'Cambió el proveedor',
      });
    });
    expect(
      await screen.findByText('Solicitud enviada; la aprobará El auditor dueño.'),
    ).toBeInTheDocument();
  });

  it('con una solicitud pendiente el área no puede pedir otra', async () => {
    servidor('auditado', {
      [`GET ${RUTA}`]: datos(detalleDe({ reprogramaciones: [reprogramacion()] })),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('Pendiente')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Solicitar reprogramación' }),
    ).not.toBeInTheDocument();
  });

  it('quien corresponde al nivel aprueba tras confirmar', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          reprogramaciones: [reprogramacion()],
          acciones: { ...SIN_ACCIONES, decidirReprogramacion: true },
        }),
      ),
      [`POST /api/v1/reprogramaciones/${ID_SOLICITUD}/aprobar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByText(/La fecha compromiso pasa a ser/)).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aprobar' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST /api/v1/reprogramaciones/${ID_SOLICITUD}/aprobar`),
      ).toHaveLength(1);
    });
    expect(await screen.findByText('Reprogramación aprobada.')).toBeInTheDocument();
  });

  it('rechazar exige el motivo', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          cantidadReprogramaciones: 1,
          reprogramaciones: [reprogramacion({ nivel: 'jefatura' })],
          acciones: { ...SIN_ACCIONES, decidirReprogramacion: true },
        }),
      ),
      [`POST /api/v1/reprogramaciones/${ID_SOLICITUD}/rechazar`]: { estado: 204 },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }));
    const modal = await screen.findByRole('dialog', { name: 'Rechazar Reprogramación' });
    await userEvent.click(within(modal).getByRole('button', { name: 'Rechazar' }));
    expect(
      llamadasA(llamadas, `POST /api/v1/reprogramaciones/${ID_SOLICITUD}/rechazar`),
    ).toHaveLength(0);
    await userEvent.type(within(modal).getByLabelText('Motivo'), 'Es demasiado tiempo');
    await userEvent.click(within(modal).getByRole('button', { name: 'Rechazar' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST /api/v1/reprogramaciones/${ID_SOLICITUD}/rechazar`)[0]?.cuerpo,
      ).toEqual({ nota: 'Es demasiado tiempo' });
    });
  });

  it('quien no corresponde al nivel ve la solicitud pero no puede decidirla', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({ reprogramaciones: [reprogramacion({ nivel: 'gerencia' })] }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(await screen.findByText('La Gerencia General')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument();
  });
});

describe('verificación posterior y reincidencia', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;

  const verificacion = (cambios: object = {}) => ({
    venceEl: '2027-09-06',
    vencida: false,
    resultado: null,
    nota: null,
    verificadoEn: null,
    hallazgoNuevo: null,
    ...cambios,
  });

  const detalleDe = (cambios: object = {}) => ({
    ...hallazgo({ estado: 'completado', alerta: 'cerrado', porcentajeAvance: 100 }),
    condicion: 'x',
    criterio: '',
    causaRaiz: '',
    recomendacion: '',
    levantadoPor: 'Andrés Molina',
    fechaCompromisoOriginal: '2027-05-01',
    cerradoEl: '2027-03-10',
    reincidenciaDe: null,
    plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
    proximaReprogramacion: 'auditor',
    planAccion: null,
    riesgoAsumido: null,
    entregable: null,
    verificacionPosterior: verificacion(),
    reprogramaciones: [],
    eventos: [],
    ...cambios,
  });

  it('muestra cuándo vence la verificación y si ya está pendiente', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(detalleDe({ verificacionPosterior: verificacion({ vencida: true }) })),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const tarjeta = await screen.findByRole('region', { name: 'Verificación posterior' });
    expect(within(tarjeta).getByText(/Vence el .*2027/)).toBeInTheDocument();
    expect(within(tarjeta).getByText('Pendiente de verificar')).toBeInTheDocument();
    expect(within(tarjeta).queryByRole('button')).not.toBeInTheDocument();
  });

  it('el auditor dueño confirma la implementación', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({ acciones: { ...SIN_ACCIONES, registrarVerificacion: true } }),
      ),
      [`POST ${RUTA}/verificacion`]: { cuerpo: { datos: { hallazgoNuevo: null } } },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar la verificación' }));
    const modal = await screen.findByRole('dialog', {
      name: 'Registrar Verificación',
    });
    await userEvent.selectOptions(within(modal).getByLabelText('Resultado'), 'confirmada');
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar' }));
    await waitFor(() => {
      expect(llamadas.find((l) => l.clave === `POST ${RUTA}/verificacion`)?.cuerpo).toEqual({
        resultado: 'confirmada',
      });
    });
    expect(await screen.findByText('Verificación registrada.')).toBeInTheDocument();
  });

  it('una reincidencia exige lo encontrado y avisa del hallazgo nuevo', async () => {
    const { llamadas } = servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({ acciones: { ...SIN_ACCIONES, registrarVerificacion: true } }),
      ),
      [`POST ${RUTA}/verificacion`]: {
        cuerpo: { datos: { hallazgoNuevo: { id: 'nuevo', codigo: 'INF2027-1-1-R' } } },
      },
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar la verificación' }));
    const modal = await screen.findByRole('dialog', {
      name: 'Registrar Verificación',
    });
    await userEvent.selectOptions(within(modal).getByLabelText('Resultado'), 'reincidente');
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar' }));
    expect(await within(modal).findByText('Escriba el motivo.')).toBeInTheDocument();
    expect(llamadas.filter((l) => l.clave === `POST ${RUTA}/verificacion`)).toHaveLength(0);

    await userEvent.type(
      within(modal).getByLabelText('Lo encontrado en la verificación'),
      'El revisor no firma',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar' }));
    await waitFor(() => {
      expect(llamadas.find((l) => l.clave === `POST ${RUTA}/verificacion`)?.cuerpo).toEqual({
        resultado: 'reincidente',
        nota: 'El revisor no firma',
      });
    });
    expect(
      await screen.findByText('Verificación registrada. Se creó el hallazgo INF2027-1-1-R.'),
    ).toBeInTheDocument();
  });

  it('un hallazgo verificado como reincidente enlaza al hallazgo nuevo', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          verificacionPosterior: verificacion({
            vencida: true,
            resultado: 'reincidente',
            nota: 'El revisor no firma',
            verificadoEn: '2027-09-07T15:00:00.000Z',
            hallazgoNuevo: { id: 'nuevo', codigo: 'INF2027-1-1-R' },
          }),
        }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const tarjeta = await screen.findByRole('region', { name: 'Verificación posterior' });
    expect(within(tarjeta).getByText('Reincidente')).toBeInTheDocument();
    expect(within(tarjeta).getByText('El revisor no firma')).toBeInTheDocument();
    expect(within(tarjeta).getByRole('link', { name: 'INF2027-1-1-R' })).toHaveAttribute(
      'href',
      '/hallazgos/nuevo',
    );
    expect(within(tarjeta).queryByText('Pendiente de verificar')).not.toBeInTheDocument();
  });

  it('un hallazgo de reincidencia indica de cuál proviene', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(
        detalleDe({
          verificacionPosterior: null,
          estado: 'esperando_respuesta',
          alerta: 'sin_plan',
          reincidenciaDe: { id: 'origen', codigo: 'INF2027-1-1' },
        }),
      ),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    expect(await screen.findByRole('link', { name: 'INF2027-1-1' })).toHaveAttribute(
      'href',
      '/hallazgos/origen',
    );
  });
});

describe('panel lateral, bitácora y accesos a evidencias', () => {
  const ID = '66666666-6666-4666-8666-666666666666';
  const RUTA = `/api/v1/hallazgos/${ID}`;
  const LISTA = 'GET /api/v1/hallazgos?pagina=1&tamanoPagina=20';

  const detalleDe = (cambios: object = {}) => ({
    ...hallazgo({ estado: 'en_curso', porcentajeAvance: 40 }),
    condicion: 'Tres meses sin revisión',
    criterio: '',
    causaRaiz: '',
    recomendacion: '',
    levantadoPor: 'Andrés Molina',
    fechaCompromisoOriginal: '2027-05-01',
    cerradoEl: null,
    reincidenciaDe: null,
    plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
    proximaReprogramacion: 'auditor',
    planAccion: null,
    riesgoAsumido: null,
    entregable: null,
    verificacionPosterior: null,
    reprogramaciones: [],
    eventos: [
      {
        id: '1',
        tipo: 'creado',
        nombreActor: 'Andrés Molina',
        ocurridoEn: '2027-03-01T15:00:00.000Z',
        datos: { codigo: 'INF2027-1-1', riesgo: 'alto' },
      },
      {
        id: '2',
        tipo: 'evidencia_subida',
        nombreActor: 'Carlos Ríos',
        ocurridoEn: '2027-03-12T15:00:00.000Z',
        datos: { nombre: 'politica.pdf', version: 2 },
      },
      {
        id: '3',
        tipo: 'reabierto',
        nombreActor: 'Andrés Molina',
        ocurridoEn: '2027-03-13T15:00:00.000Z',
        datos: { motivo: 'Se cerró por error', excedePlazo: true, interno: null },
      },
    ],
    ...cambios,
  });

  const acceso = (cambios: object = {}) => ({
    id: '1',
    evidencia: { id: 'e1', nombre: 'politica.pdf', version: 2 },
    usuario: 'Paola Vega',
    ocurridoEn: '2027-03-14T15:00:00.000Z',
    ip: '10.0.0.8',
    ...cambios,
  });

  it('la bitácora muestra el detalle de cada movimiento con etiquetas', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`GET ${RUTA}/accesos-evidencias`]: datos([]),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Historial');
    const bitacora = await screen.findByRole('region', { name: 'Historial' });
    expect(within(bitacora).getByText('Evidencia: politica.pdf · Versión: 2')).toBeInTheDocument();
    expect(
      within(bitacora).getByText('Motivo: Se cerró por error · Excede el plazo: Sí'),
    ).toBeInTheDocument();
    // Lo que el panel no conoce se omite.
    expect(within(bitacora).queryByText(/interno/i)).not.toBeInTheDocument();
  });

  it('el equipo de auditoría ve los accesos a las evidencias y el enlace a los papeles del informe', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`GET ${RUTA}/accesos-evidencias`]: datos([
        acceso(),
        acceso({ id: '2', usuario: 'Carlos Ríos', ip: null }),
      ]),
    });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    const accesos = await screen.findByRole('list', { name: 'Accesos Evidencias' });
    expect(await within(accesos).findByText(/Paola Vega/)).toBeInTheDocument();
    expect(within(accesos).getByText(/Carlos Ríos/)).toBeInTheDocument();
    expect(within(accesos).getByText('10.0.0.8')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Papeles de trabajo del informe INF2027-1' }),
    ).toHaveAttribute('href', `/informes/${INFORME}`);
  });

  it('sin accesos lo dice, y Gerencia no ve ni los accesos ni el enlace a los papeles', async () => {
    servidor('auditor', {
      [`GET ${RUTA}`]: datos(detalleDe()),
      [`GET ${RUTA}/accesos-evidencias`]: datos([]),
    });
    const { unmount } = renderizarAplicacion(`/hallazgos/${ID}`);
    await irAPestana('Plan y seguimiento');
    expect(
      await screen.findByText('Todavía nadie abrió las evidencias de este hallazgo.'),
    ).toBeInTheDocument();
    unmount();
    reiniciarEntorno();

    servidor('gerencia', { [`GET ${RUTA}`]: datos(detalleDe()) });
    renderizarAplicacion(`/hallazgos/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'INF2027-1-1' });
    expect(screen.queryByText('Accesos Evidencias')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Papeles de trabajo/ })).not.toBeInTheDocument();
  });

  it('desde la lista se abre el panel lateral con el detalle y sus acciones, sin salir de la lista', async () => {
    servidor('auditor', {
      [LISTA]: pagina([hallazgo()]),
      [`GET ${RUTA}`]: datos(
        detalleDe({ acciones: { ...SIN_ACCIONES, registrarVerificacion: false, reabrir: true } }),
      ),
      [`GET ${RUTA}/accesos-evidencias`]: datos([acceso()]),
    });
    renderizarAplicacion('/hallazgos');
    await userEvent.click(await screen.findByRole('button', { name: 'Ver detalle: INF2027-1-1' }));

    const panel = await screen.findByRole('dialog', { name: 'Conciliaciones sin revisar' });
    expect(within(panel).getByText('INF2027-1-1')).toBeInTheDocument();
    expect(within(panel).getByText('Tres meses sin revisión')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Reabrir el hallazgo' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Abrir en pantalla completa' })).toHaveAttribute(
      'href',
      `/hallazgos/${ID}`,
    );
    await userEvent.click(within(panel).getByRole('tab', { name: 'Plan y seguimiento' }));
    expect(await within(panel).findByText(/Paola Vega/)).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Conciliaciones sin revisar' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('table', { name: 'Hallazgos' })).toBeInTheDocument();
  });

  it('una acción del panel funciona igual que en la pantalla completa', async () => {
    const { llamadas } = servidor('auditor', {
      [LISTA]: pagina([hallazgo()]),
      [`GET ${RUTA}`]: datos(detalleDe({ acciones: { ...SIN_ACCIONES, reabrir: true } })),
      [`GET ${RUTA}/accesos-evidencias`]: datos([]),
      [`POST ${RUTA}/reabrir`]: { estado: 204 },
    });
    renderizarAplicacion('/hallazgos');
    await userEvent.click(await screen.findByRole('button', { name: 'Ver detalle: INF2027-1-1' }));
    const panel = await screen.findByRole('dialog', { name: 'Conciliaciones sin revisar' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Reabrir el hallazgo' }));
    const modal = await screen.findByRole('dialog', { name: 'Reabrir Hallazgo' });
    await userEvent.type(within(modal).getByLabelText('Motivo'), 'Se cerró por error');
    await userEvent.click(within(modal).getByRole('button', { name: 'Reabrir' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${RUTA}/reabrir`)[0]?.cuerpo).toEqual({
        motivo: 'Se cerró por error',
      });
    });
  });
});
