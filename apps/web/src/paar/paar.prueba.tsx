import type {
  ClaveRolBase,
  RespuestaActividad,
  RespuestaCapacidad,
  RespuestaCatalogoNormativo,
  RespuestaMapaCalor,
  RespuestaPlan,
  RespuestaPrioridad,
  RespuestaUnidad,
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
const BASE = '/api/v1/planes';

const datos = (valor: unknown): RespuestaFalsa => ({ cuerpo: { datos: valor } });

function plan(cambios: Partial<RespuestaPlan> = {}): RespuestaPlan {
  return {
    anio: 2027,
    estado: 'borrador',
    numeroActaAprobacion: null,
    aprobadoEn: null,
    enviadoEn: null,
    origen: 'en_blanco',
    version: 3,
    contexto: [{ etiqueta: 'Activos', valor: 'USD 58,4 millones' }],
    objetivos: ['Cubrir los riesgos críticos'],
    brechas: [],
    capacidad: {
      personas: 4,
      diasLaborables: 234,
      horasPorDia: 8,
      horasCapacitacion: 80,
      porcentajeAdministracion: 10,
      porcentajeReserva: 10,
    },
    cantidadUnidades: 2,
    cantidadActividades: 3,
    fechaLimiteEnvio: '15/12',
    ...cambios,
  };
}

const UNIDADES: RespuestaUnidad[] = [
  {
    codigo: 'U1',
    nombre: 'Crédito',
    duenoProceso: 'Gerencia de Negocios',
    normativa: '',
    impacto: 5,
    probabilidad: 5,
    puntaje: 25,
    nivel: { nombre: 'Crítico', color: 'rojo' },
    ultimaAuditoria: 'Nunca',
    esNormativa: false,
    justificacion: 'Cartera en crecimiento',
    justificacionSinTrabajo: '',
  },
  {
    codigo: 'U4',
    nombre: 'Tecnología',
    duenoProceso: 'Jefatura de TI',
    normativa: '',
    impacto: 3,
    probabilidad: 3,
    puntaje: 9,
    nivel: { nombre: 'Medio', color: 'amarillo' },
    ultimaAuditoria: null,
    esNormativa: true,
    justificacion: '',
    justificacionSinTrabajo: '',
  },
];

function mapa(): RespuestaMapaCalor {
  const nivel = (puntaje: number): RespuestaMapaCalor['celdas'][number]['nivel'] =>
    puntaje >= 16
      ? { nombre: 'Crítico', color: 'rojo' }
      : puntaje >= 5
        ? { nombre: 'Medio', color: 'amarillo' }
        : { nombre: 'Bajo', color: 'verde' };
  const celdas: RespuestaMapaCalor['celdas'] = [];
  for (let impacto = 5; impacto >= 1; impacto--) {
    for (let probabilidad = 1; probabilidad <= 5; probabilidad++) {
      const codigos = [
        impacto === 5 && probabilidad === 5 ? 'U1' : '',
        impacto === 3 && probabilidad === 3 ? 'U4' : '',
      ].filter(Boolean);
      celdas.push({
        impacto,
        probabilidad,
        puntaje: impacto * probabilidad,
        nivel: nivel(impacto * probabilidad),
        unidades: codigos,
      });
    }
  }
  return { tamano: 5, celdas };
}

const U1_SIN_TRABAJO = {
  codigo: 'U1',
  nombre: 'Crédito',
  puntaje: 25,
  nivel: 'Crítico',
  justificacionSinTrabajo: '',
};

function prioridad(cambios: Partial<RespuestaPrioridad> = {}): RespuestaPrioridad {
  return {
    nivelesObligatorios: ['Crítico', 'Alto'],
    ranking: [
      { ...U1_SIN_TRABAJO, mesInicio: null, obligatoria: true },
      {
        codigo: 'U4',
        nombre: 'Tecnología',
        puntaje: 9,
        nivel: 'Medio',
        justificacionSinTrabajo: '',
        mesInicio: 3,
        obligatoria: false,
      },
    ],
    sinActividad: [U1_SIN_TRABAJO],
    sinJustificar: [U1_SIN_TRABAJO],
    advertenciasOrden: [],
    ...cambios,
  };
}

const COBERTURA_COMPLETA = prioridad({
  ranking: [
    { ...U1_SIN_TRABAJO, mesInicio: 2, obligatoria: true },
    {
      codigo: 'U4',
      nombre: 'Tecnología',
      puntaje: 9,
      nivel: 'Medio',
      justificacionSinTrabajo: '',
      mesInicio: 3,
      obligatoria: false,
    },
  ],
  sinActividad: [],
  sinJustificar: [],
});

const capacidad: RespuestaCapacidad = {
  supuestos: {
    personas: 4,
    diasLaborables: 234,
    horasPorDia: 8,
    horasCapacitacion: 80,
    porcentajeAdministracion: 10,
    porcentajeReserva: 10,
  },
  calculada: {
    bruta: 7488,
    capacitacion: 320,
    administracion: 750,
    reserva: 750,
    disponibles: 5668,
    porPersona: 1417,
  },
  integrantes: [
    {
      id: 'ja',
      codigo: 'JA',
      nombre: 'Paola Vega',
      porDestino: {
        basada_en_riesgo: 620,
        normativa: 250,
        continua: 0,
        solicitud_direccion: 0,
        seguimiento: 100,
        informes: 448,
      },
      total: 1418,
      capacidad: 1417,
      diferencia: 1,
      horasSeguimiento: 100,
      horasInformes: 448,
    },
    {
      id: 'a1',
      codigo: 'A1',
      nombre: 'Rosa Paredes',
      porDestino: {
        basada_en_riesgo: 1040,
        normativa: 300,
        continua: 0,
        solicitud_direccion: 0,
        seguimiento: 77,
        informes: 0,
      },
      total: 1417,
      capacidad: 1417,
      diferencia: 0,
      horasSeguimiento: 77,
      horasInformes: 0,
    },
  ],
  uso: [
    { destino: 'basada_en_riesgo', horas: 3400, fraccionDisponible: 0.5999 },
    { destino: 'normativa', horas: 1250, fraccionDisponible: 0.2205 },
    { destino: 'continua', horas: 0, fraccionDisponible: 0 },
    { destino: 'solicitud_direccion', horas: 0, fraccionDisponible: 0 },
    { destino: 'seguimiento', horas: 570, fraccionDisponible: 0.1006 },
    { destino: 'informes', horas: 448, fraccionDisponible: 0.079 },
  ],
  totalAsignado: 5668,
  diferenciaConDisponibles: 0,
};

const ACTIVIDADES: RespuestaActividad[] = [
  {
    id: 'act-1',
    codigo: 'N1',
    nombre: 'Revisión de EE. FF. para la SEPS',
    objetivo: '',
    tipo: 'normativa',
    estado: 'planificada',
    codigoUnidad: null,
    meses: [1, 2, 7],
    textoPeriodo: 'Ene–feb y jul',
    noPlanificada: false,
    solicitadaPor: null,
    fechaSolicitud: null,
    actividadNormativaId: 'cat-1',
    horas: [{ integranteId: 'ja', codigo: 'JA', nombre: 'Paola Vega', horas: 300 }],
    totalHoras: 300,
    version: 1,
  },
  {
    id: 'act-2',
    codigo: 'U1',
    nombre: 'Auditoría de crédito',
    objetivo: 'Revisar la originación',
    tipo: 'basada_en_riesgo',
    estado: 'planificada',
    codigoUnidad: 'U1',
    meses: [3, 4, 5],
    textoPeriodo: 'Mar–may',
    noPlanificada: false,
    solicitadaPor: null,
    fechaSolicitud: null,
    actividadNormativaId: null,
    horas: [{ integranteId: 'a1', codigo: 'A1', nombre: 'Rosa Paredes', horas: 120 }],
    totalHoras: 120,
    version: 2,
  },
];

const CATALOGO: RespuestaCatalogoNormativo[] = [
  {
    id: 'cat-1',
    nombre: 'Revisión de EE. FF. para la SEPS',
    periodicidad: 'Ene–feb y jul',
    horasSugeridas: 300,
    responsable: { id: 'ja', codigo: 'JA', nombre: 'Paola Vega' },
    mesesSugeridos: [1, 2, 7],
    periodoReconocido: true,
    yaEnPlan: 'N1',
  },
  {
    id: 'cat-2',
    nombre: 'Conducta de mercado',
    periodicidad: 'Semestral',
    horasSugeridas: 200,
    responsable: { id: 'a1', codigo: 'A1', nombre: 'Rosa Paredes' },
    mesesSugeridos: [6, 12],
    periodoReconocido: true,
    yaEnPlan: null,
  },
  {
    id: 'cat-3',
    nombre: 'Plan de recuperación',
    periodicidad: 'Según calendario SEPS',
    horasSugeridas: 250,
    responsable: null,
    mesesSugeridos: [],
    periodoReconocido: false,
    yaEnPlan: null,
  },
];

/** Servidor con el plan 2027 completo; `rutas` agrega o reemplaza respuestas. */
function servidor(
  rol: ClaveRolBase,
  rutas: Record<string, RespuestaFalsa | ((cuerpo: unknown) => RespuestaFalsa)> = {},
  elPlan: RespuestaPlan = plan(),
) {
  return instalarServidorFalso({
    [SESION]: respuestaSesion(sesionDe(rol)),
    [`GET ${BASE}`]: datos([
      { anio: 2027, estado: 'borrador', numeroActaAprobacion: null, enviadoEn: null, version: 3 },
      {
        anio: 2026,
        estado: 'enviado',
        numeroActaAprobacion: 'CV-061-2025',
        enviadoEn: '2025-12-12',
        version: 5,
      },
    ]),
    [`GET ${BASE}/2027`]: datos(elPlan),
    [`GET ${BASE}/2027/unidades`]: datos(UNIDADES),
    [`GET ${BASE}/2027/mapa-calor`]: datos(mapa()),
    [`GET ${BASE}/2027/prioridad`]: datos(prioridad()),
    [`GET ${BASE}/2027/capacidad`]: datos(capacidad),
    [`GET ${BASE}/2027/actividades`]: datos(ACTIVIDADES),
    [`GET ${BASE}/2027/catalogo-normativo`]: datos(CATALOGO),
    ...rutas,
  });
}

const llamadasA = (llamadas: { clave: string; cuerpo: unknown }[], clave: string) =>
  llamadas.filter((l) => l.clave === clave);

describe('lista de planes', () => {
  it('muestra cada año con su estado y su acta', async () => {
    servidor('auditor');
    renderizarAplicacion('/paar');
    const tabla = await screen.findByRole('table', { name: 'Planes anuales de auditoría' });
    expect(within(tabla).getByText('2027')).toBeInTheDocument();
    expect(within(tabla).getByText('Borrador')).toBeInTheDocument();
    expect(within(tabla).getByText('Enviado al ente de control')).toBeInTheDocument();
    expect(within(tabla).getByText('CV-061-2025')).toBeInTheDocument();
  });

  it('«Nuevo plan» lo ve quien puede crear planes, no Gerencia', async () => {
    servidor('jefatura_auditoria');
    const { unmount } = renderizarAplicacion('/paar');
    expect(await screen.findByRole('button', { name: 'Nuevo plan' })).toBeInTheDocument();
    unmount();
    reiniciarEntorno();
    servidor('gerencia');
    renderizarAplicacion('/paar');
    await screen.findByRole('table', { name: 'Planes anuales de auditoría' });
    expect(screen.queryByRole('button', { name: 'Nuevo plan' })).not.toBeInTheDocument();
  });

  it('crea un plan en blanco y abre su detalle', async () => {
    const { llamadas } = servidor('auditor', {
      [`POST ${BASE}`]: { estado: 201, cuerpo: { datos: { anio: 2028 } } },
      [`GET ${BASE}/2028`]: datos(plan({ anio: 2028 })),
      [`GET ${BASE}/2028/unidades`]: datos([]),
      [`GET ${BASE}/2028/mapa-calor`]: datos(mapa()),
      [`GET ${BASE}/2028/prioridad`]: datos(
        prioridad({ ranking: [], sinActividad: [], sinJustificar: [] }),
      ),
      [`GET ${BASE}/2028/capacidad`]: datos(capacidad),
    });
    renderizarAplicacion('/paar');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo plan' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo plan anual' });
    const anio = within(modal).getByLabelText('Año del plan');
    await userEvent.clear(anio);
    await userEvent.type(anio, '2028');
    await userEvent.click(within(modal).getByRole('button', { name: 'Crear plan' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'PAAR 2028' })).toBeInTheDocument();
    expect(llamadasA(llamadas, `POST ${BASE}`)[0]?.cuerpo).toEqual({
      anio: 2028,
      origen: 'en_blanco',
    });
  });

  it('copia un plan anterior indicando de qué año', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`POST ${BASE}`]: { estado: 201, cuerpo: { datos: { anio: 2028 } } },
      [`GET ${BASE}/2028`]: datos(plan({ anio: 2028 })),
      [`GET ${BASE}/2028/unidades`]: datos([]),
      [`GET ${BASE}/2028/mapa-calor`]: datos(mapa()),
      [`GET ${BASE}/2028/prioridad`]: datos(
        prioridad({ ranking: [], sinActividad: [], sinJustificar: [] }),
      ),
      [`GET ${BASE}/2028/capacidad`]: datos(capacidad),
    });
    renderizarAplicacion('/paar');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo plan' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo plan anual' });
    await userEvent.clear(within(modal).getByLabelText('Año del plan'));
    await userEvent.type(within(modal).getByLabelText('Año del plan'), '2028');
    await userEvent.selectOptions(within(modal).getByLabelText('Cómo empezar'), 'copia');
    await userEvent.selectOptions(within(modal).getByLabelText('Plan que se copia'), '2026');
    await userEvent.click(within(modal).getByRole('button', { name: 'Crear plan' }));
    await screen.findByRole('heading', { level: 1, name: 'PAAR 2028' });
    expect(llamadasA(llamadas, `POST ${BASE}`)[0]?.cuerpo).toEqual({
      anio: 2028,
      origen: 'copia',
      copiarDesdeAnio: 2026,
    });
  });

  it('un año repetido muestra el error en el formulario', async () => {
    servidor('auditor', { [`POST ${BASE}`]: errorApi(422, 'PLAN_ANIO_EXISTE') });
    renderizarAplicacion('/paar');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo plan' }));
    const modal = await screen.findByRole('dialog', { name: 'Nuevo plan anual' });
    await userEvent.clear(within(modal).getByLabelText('Año del plan'));
    await userEvent.type(within(modal).getByLabelText('Año del plan'), '2027');
    await userEvent.click(within(modal).getByRole('button', { name: 'Crear plan' }));
    expect(await within(modal).findByRole('alert')).toHaveTextContent(
      'Ya existe un plan para ese año.',
    );
  });
});

describe('detalle del plan', () => {
  it('muestra el título, el estado en los pasos y las pestañas', async () => {
    servidor('jefatura_auditoria');
    renderizarAplicacion('/paar/2027');
    expect(await screen.findByRole('heading', { level: 1, name: 'PAAR 2027' })).toBeInTheDocument();
    const pasos = screen.getByRole('list', { name: 'Estado del plan' });
    expect(within(pasos).getAllByRole('listitem')[0]).toHaveAttribute('aria-current', 'step');
    expect(screen.getAllByRole('tab').map((p) => p.textContent)).toEqual([
      'Resumen',
      'Matriz de riesgos',
      'Cronograma',
      'Actividades',
      'Recursos',
    ]);
  });

  it('según el rol y el estado se ofrecen unas acciones u otras', async () => {
    const acciones = async (rol: ClaveRolBase, elPlan: RespuestaPlan) => {
      reiniciarEntorno();
      servidor(rol, {}, elPlan);
      const { unmount } = renderizarAplicacion('/paar/2027');
      await screen.findByRole('heading', { level: 1, name: 'PAAR 2027' });
      const nombres = screen
        .getAllByRole('button')
        .map((b) => b.textContent.trim())
        .filter((n) => /plan|aprobación|envío/i.test(n));
      unmount();
      return nombres;
    };
    expect(await acciones('jefatura_auditoria', plan())).toEqual([
      'Aprobar plan anual',
      'Eliminar plan',
    ]);
    expect(await acciones('auditor', plan())).toEqual(['Eliminar plan']);
    expect(
      await acciones(
        'jefatura_auditoria',
        plan({ estado: 'aprobado', numeroActaAprobacion: 'CV-1' }),
      ),
    ).toEqual(['Registrar envío al ente de control', 'Anular aprobación']);
    expect(await acciones('jefatura_auditoria', plan({ estado: 'enviado' }))).toEqual([]);
    expect(await acciones('gerencia', plan({ estado: 'aprobado' }))).toEqual([]);
  });

  it('un plan que no existe (o que el rol no ve) muestra «no encontrado»', async () => {
    servidor('gerencia', { [`GET ${BASE}/2027`]: errorApi(404, 'NO_ENCONTRADO') });
    renderizarAplicacion('/paar/2027');
    expect(
      await screen.findByText('No se encontró el dato. Puede que otra persona lo haya eliminado.'),
    ).toBeInTheDocument();
  });
});

describe('resumen', () => {
  it('muestra los datos del plan, el contexto y los objetivos', async () => {
    servidor(
      'gerencia',
      {},
      plan({
        estado: 'aprobado',
        numeroActaAprobacion: 'CV-052-2027',
        aprobadoEn: '2026-12-09T15:00:00.000Z',
        origen: 'copia:2026',
      }),
    );
    renderizarAplicacion('/paar/2027');
    await screen.findByRole('heading', { level: 1, name: 'PAAR 2027' });
    expect(screen.getByText('CV-052-2027')).toBeInTheDocument();
    expect(screen.getByText('09/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Copia del plan 2026')).toBeInTheDocument();
    expect(screen.getByText('15/12 del año anterior')).toBeInTheDocument();
    expect(screen.getByText('USD 58,4 millones')).toBeInTheDocument();
    expect(screen.getByText('Cubrir los riesgos críticos')).toBeInTheDocument();
  });

  it('la Jefatura edita los objetivos en borrador y se guardan al salir con la versión vigente', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`PATCH ${BASE}/2027`]: { estado: 204 },
    });
    renderizarAplicacion('/paar/2027');
    const campo = await screen.findByLabelText('Objetivos, uno por línea');
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Primero{Enter}Segundo');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/2027`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/2027`)[0]?.cuerpo).toEqual({
      version: 3,
      objetivos: ['Primero', 'Segundo'],
    });
  });

  it('el Auditor y un plan aprobado los ven sin poder editarlos', async () => {
    servidor('auditor');
    renderizarAplicacion('/paar/2027');
    await screen.findByRole('heading', { level: 1, name: 'PAAR 2027' });
    expect(screen.queryByRole('textbox', { name: /Objetivos/ })).not.toBeInTheDocument();
    expect(screen.getByText('Cubrir los riesgos críticos')).toBeInTheDocument();
  });
});

describe('origen del plan', () => {
  it('un plan importado muestra el nombre del archivo, no el código interno', async () => {
    servidor('auditor', {}, plan({ origen: 'importacion:PAAR_ejemplo.xlsx' }));
    renderizarAplicacion('/paar/2027');
    expect(await screen.findByText('Importado de PAAR_ejemplo.xlsx')).toBeInTheDocument();
  });
});

describe('aprobación', () => {
  async function abrirAprobar(rutas: Record<string, RespuestaFalsa> = {}, elPlan = plan()) {
    const servicio = servidor('jefatura_auditoria', rutas, elPlan);
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar plan anual' }));
    return {
      ...servicio,
      modal: await screen.findByRole('dialog', { name: 'Aprobar el plan anual 2027' }),
    };
  }

  it('lista lo que falta y no deja aprobar mientras haya una unidad obligatoria sin trabajo ni justificación (RF-25)', async () => {
    const { modal } = await abrirAprobar();
    await within(modal).findByText(
      /U1 · Crédito \(Crítico, 25 puntos\) no tiene trabajo ni justificación/,
    );
    expect(within(modal).getByRole('button', { name: 'Aprobar plan' })).toBeDisabled();
  });

  it('un plan sin actividades también lo avisa', async () => {
    const { modal } = await abrirAprobar(
      { [`GET ${BASE}/2027/prioridad`]: datos(COBERTURA_COMPLETA) },
      plan({ cantidadActividades: 0 }),
    );
    expect(await within(modal).findByText('El plan no tiene actividades.')).toBeInTheDocument();
    expect(within(modal).getByRole('button', { name: 'Aprobar plan' })).toBeDisabled();
  });

  it('con la cobertura completa pide el acta y aprueba', async () => {
    const { llamadas, modal } = await abrirAprobar({
      [`GET ${BASE}/2027/prioridad`]: datos(COBERTURA_COMPLETA),
      [`POST ${BASE}/2027/aprobar`]: { estado: 204 },
    });
    expect(within(modal).queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.type(
      within(modal).getByLabelText('Número de acta del órgano aprobador'),
      'CV-052-2027',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Aprobar plan' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/aprobar`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/aprobar`)[0]?.cuerpo).toEqual({
      acta: 'CV-052-2027',
    });
  });

  it('si la API rechaza (el acta en blanco) lo explica dentro del formulario', async () => {
    const { modal } = await abrirAprobar({
      [`GET ${BASE}/2027/prioridad`]: datos(COBERTURA_COMPLETA),
      [`POST ${BASE}/2027/aprobar`]: errorApi(422, 'ACTA_REQUERIDA'),
    });
    await userEvent.click(within(modal).getByRole('button', { name: 'Aprobar plan' }));
    expect(
      await within(modal).findByText('Escriba el número de acta del órgano aprobador.'),
    ).toBeInTheDocument();
  });
});

describe('anular, enviar y eliminar', () => {
  const aprobado = plan({ estado: 'aprobado', numeroActaAprobacion: 'CV-052-2027' });

  it('anular la aprobación pide el motivo y lo envía', async () => {
    const { llamadas } = servidor(
      'jefatura_auditoria',
      { [`POST ${BASE}/2027/anular-aprobacion`]: { estado: 204 } },
      aprobado,
    );
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('button', { name: 'Anular aprobación' }));
    const modal = await screen.findByRole('dialog', { name: 'Anular la aprobación' });
    await userEvent.type(within(modal).getByLabelText('Motivo'), 'El órgano pidió otra unidad');
    await userEvent.click(within(modal).getByRole('button', { name: 'Anular aprobación' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/anular-aprobacion`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/anular-aprobacion`)[0]?.cuerpo).toEqual({
      motivo: 'El órgano pidió otra unidad',
    });
  });

  it('registrar el envío manda la fecha y avisa si quedó fuera de plazo', async () => {
    const { llamadas } = servidor(
      'jefatura_auditoria',
      { [`POST ${BASE}/2027/envio`]: datos({ fueraDePlazo: true }) },
      aprobado,
    );
    renderizarAplicacion('/paar/2027');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Registrar envío al ente de control' }),
    );
    const modal = await screen.findByRole('dialog', {
      name: 'Registrar el envío al ente de control',
    });
    expect(within(modal).getByLabelText('Fecha de envío')).toHaveAccessibleDescription(
      'La fecha límite configurada es el 15/12 del año anterior al plan.',
    );
    await userEvent.click(within(modal).getByRole('button', { name: 'Registrar envío' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/envio`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/envio`)[0]?.cuerpo).toMatchObject({
      enviadoEl: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as string,
    });
    expect(
      await screen.findByText('Envío registrado, pero fuera de la fecha límite configurada.'),
    ).toBeInTheDocument();
  });

  it('eliminar el borrador pide confirmación y vuelve a la lista', async () => {
    const { llamadas } = servidor('auditor', { [`DELETE ${BASE}/2027`]: { estado: 204 } });
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar plan' }));
    const dialogo = await screen.findByRole('alertdialog', { name: 'Eliminar el plan 2027' });
    expect(llamadasA(llamadas, `DELETE ${BASE}/2027`)).toHaveLength(0);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar plan' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Planes anuales' }),
    ).toBeInTheDocument();
    expect(llamadasA(llamadas, `DELETE ${BASE}/2027`)).toHaveLength(1);
  });
});

describe('matriz de riesgos', () => {
  async function abrirMatriz(
    rol: ClaveRolBase = 'jefatura_auditoria',
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
    elPlan = plan(),
  ) {
    const servicio = servidor(rol, rutas, elPlan);
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Matriz de riesgos' }));
    await screen.findByRole('table', { name: 'Unidades auditables' });
    return servicio;
  }

  it('muestra las unidades con su puntaje y nivel, y el mapa de calor con los códigos', async () => {
    await abrirMatriz();
    const tabla = screen.getByRole('table', { name: 'Unidades auditables' });
    const fila = within(tabla).getByText('U1').closest('tr') as HTMLElement;
    expect(within(fila).getByText('25')).toBeInTheDocument();
    expect(within(fila).getByText('Crítico')).toBeInTheDocument();
    const celda = await screen.findByTitle('Impacto 5 × probabilidad 5 = 25');
    expect(celda).toHaveTextContent('U1');
    expect(screen.getByTitle('Impacto 3 × probabilidad 3 = 9')).toHaveTextContent('U4');
  });

  it('el panel de prioridad señala la unidad obligatoria sin trabajo y la justificación se guarda al salir', async () => {
    const { llamadas } = await abrirMatriz('jefatura_auditoria', {
      [`PATCH ${BASE}/2027/unidades/U1`]: { estado: 204 },
    });
    const panel = await screen.findByRole('region', { name: 'Prioridad por riesgo' });
    expect(
      within(panel).getByText(/Las unidades de Crítico y Alto deben tener un trabajo/),
    ).toBeInTheDocument();
    expect(within(panel).getByText('Falta justificar')).toBeInTheDocument();
    const campo = within(panel).getByLabelText('Justificación de que U1 no se audite este año');
    await userEvent.type(campo, 'Se audita en 2028');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/2027/unidades/U1`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/2027/unidades/U1`)[0]?.cuerpo).toEqual({
      justificacionSinTrabajo: 'Se audita en 2028',
    });
  });

  it('con la cobertura completa lo dice; las advertencias de orden aparecen como aviso, no como error', async () => {
    await abrirMatriz('jefatura_auditoria', {
      [`GET ${BASE}/2027/prioridad`]: datos({
        ...COBERTURA_COMPLETA,
        advertenciasOrden: [
          {
            codigoUnidad: 'U1',
            puntaje: 25,
            mesInicio: 6,
            anteriores: [{ codigoUnidad: 'U9', puntaje: 4, mesInicio: 1 }],
          },
        ],
      }),
    });
    const panel = await screen.findByRole('region', { name: 'Prioridad por riesgo' });
    expect(
      await within(panel).findByText(
        'Todas las unidades de riesgo obligatorio tienen trabajo o justificación.',
      ),
    ).toBeInTheDocument();
    const orden = within(panel).getByRole('region', { name: 'Orden sugerido' });
    expect(orden).toHaveTextContent('U1 (25 puntos) empieza en junio; antes empiezan U9 (enero).');
  });

  it('la clasificación muestra de mayor a menor riesgo, qué es obligatorio y cuándo empieza cada una', async () => {
    await abrirMatriz();
    const ranking = await screen.findByRole('table', { name: 'Unidades por puntaje de riesgo' });
    const filas = within(ranking).getAllByRole('row').slice(1);
    expect(filas[0]).toHaveTextContent('U1');
    expect(filas[0]).toHaveTextContent('Obligatoria');
    expect(filas[0]).toHaveTextContent('Sin programar');
    expect(filas[1]).toHaveTextContent('U4');
    expect(filas[1]).toHaveTextContent('marzo');
  });

  it('agrega una unidad con su calificación', async () => {
    const { llamadas } = await abrirMatriz('jefatura_auditoria', {
      [`POST ${BASE}/2027/unidades`]: { estado: 201, cuerpo: { datos: { codigo: 'U9' } } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Agregar unidad' }));
    const modal = await screen.findByRole('dialog', { name: 'Nueva unidad auditable' });
    await userEvent.type(within(modal).getByLabelText('Código'), 'u9');
    await userEvent.type(within(modal).getByLabelText('Nombre'), 'Talento humano');
    await userEvent.selectOptions(within(modal).getByLabelText('Impacto'), '4');
    await userEvent.selectOptions(within(modal).getByLabelText('Probabilidad'), '2');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/unidades`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/unidades`)[0]?.cuerpo).toMatchObject({
      codigo: 'u9',
      nombre: 'Talento humano',
      impacto: 4,
      probabilidad: 2,
    });
  });

  it('edita una unidad sin permitir cambiar su código', async () => {
    const { llamadas } = await abrirMatriz('jefatura_auditoria', {
      [`PATCH ${BASE}/2027/unidades/U4`]: { estado: 204 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Editar U4' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar la unidad U4' });
    expect(within(modal).getByLabelText('Código')).toBeDisabled();
    await userEvent.selectOptions(within(modal).getByLabelText('Impacto'), '5');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/2027/unidades/U4`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/2027/unidades/U4`)[0]?.cuerpo).toMatchObject({
      impacto: 5,
      probabilidad: 3,
    });
  });

  it('una unidad con actividades no se quita: el motivo llega como aviso', async () => {
    const { llamadas } = await abrirMatriz('jefatura_auditoria', {
      [`DELETE ${BASE}/2027/unidades/U4`]: errorApi(422, 'UNIDAD_CON_ACTIVIDADES'),
    });
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar U4' }));
    const dialogo = await screen.findByRole('alertdialog', { name: 'Eliminar la unidad U4' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar' }));
    expect(
      await screen.findByText(
        'La unidad tiene actividades en el plan. Elimínelas o muévalas primero.',
      ),
    ).toBeInTheDocument();
    expect(llamadasA(llamadas, `DELETE ${BASE}/2027/unidades/U4`)).toHaveLength(1);
  });

  it('el Auditor y un plan aprobado ven la matriz sin botones de edición', async () => {
    await abrirMatriz('auditor');
    expect(screen.queryByRole('button', { name: 'Agregar unidad' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar U4' })).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('Justificación de que U1 no se audite este año'),
    ).not.toBeInTheDocument();
  });
});

describe('recursos', () => {
  async function abrirRecursos(
    rol: ClaveRolBase = 'jefatura_auditoria',
    rutas: Record<string, RespuestaFalsa> = {},
  ) {
    const servicio = servidor(rol, rutas);
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Recursos' }));
    await screen.findByRole('table', { name: 'Carga de horas por persona' });
    return servicio;
  }

  it('muestra el cálculo de horas disponibles igual al Excel', async () => {
    await abrirRecursos();
    const tarjeta = screen.getByRole('region', { name: 'Horas disponibles' });
    expect(within(tarjeta).getByText('7.488')).toBeInTheDocument();
    // La administración y la reserva valen lo mismo (750 cada una).
    expect(within(tarjeta).getAllByText('-750', { selector: 'dd' })).toHaveLength(2);
    expect(within(tarjeta).getByText('5.668')).toBeInTheDocument();
    expect(within(tarjeta).getByText(/se redondean a la decena/)).toBeInTheDocument();
  });

  it('el uso por destino suma lo disponible y no muestra destinos vacíos', async () => {
    await abrirRecursos();
    const tabla = screen.getByRole('table', { name: 'Uso de las horas por destino' });
    expect(within(tabla).getByText('Auditorías basadas en riesgo')).toBeInTheDocument();
    expect(within(tabla).queryByText('Solicitudes de la dirección')).not.toBeInTheDocument();
    expect(within(tabla).getByText('3.400')).toBeInTheDocument();
  });

  it('la carga por persona marca la sobrecarga con texto, no solo con color', async () => {
    await abrirRecursos();
    const tabla = screen.getByRole('table', { name: 'Carga de horas por persona' });
    expect(within(tabla).getByText('+1 · Sobrecarga')).toBeInTheDocument();
    expect(within(tabla).getByText('0 · En capacidad')).toBeInTheDocument();
  });

  it('cambiar un supuesto guarda toda la capacidad con la versión vigente', async () => {
    const { llamadas } = await abrirRecursos('jefatura_auditoria', {
      [`PATCH ${BASE}/2027`]: { estado: 204 },
    });
    const campo = screen.getByLabelText('Auditores (personas)');
    await userEvent.clear(campo);
    await userEvent.type(campo, '5');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/2027`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/2027`)[0]?.cuerpo).toEqual({
      version: 3,
      capacidad: {
        personas: 5,
        diasLaborables: 234,
        horasPorDia: 8,
        horasCapacitacion: 80,
        porcentajeAdministracion: 10,
        porcentajeReserva: 10,
      },
    });
  });

  it('cambiar las horas de seguimiento de una persona envía las horas de todas', async () => {
    const { llamadas } = await abrirRecursos('jefatura_auditoria', {
      [`PUT ${BASE}/2027/horas-adicionales`]: { estado: 204 },
    });
    const campo = screen.getByLabelText('Seguimiento (h) de A1');
    await userEvent.clear(campo);
    await userEvent.type(campo, '90');
    await userEvent.tab();
    await waitFor(() => {
      expect(llamadasA(llamadas, `PUT ${BASE}/2027/horas-adicionales`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PUT ${BASE}/2027/horas-adicionales`)[0]?.cuerpo).toEqual([
      { integranteId: 'ja', horasSeguimiento: 100, horasInformes: 448 },
      { integranteId: 'a1', horasSeguimiento: 90, horasInformes: 0 },
    ]);
  });

  it('el Auditor ve los números pero no puede editar los supuestos ni las horas', async () => {
    await abrirRecursos('auditor');
    expect(screen.getByLabelText('Auditores (personas)')).toBeDisabled();
    expect(screen.queryByLabelText('Seguimiento (h) de A1')).not.toBeInTheDocument();
  });
});

describe('actividades', () => {
  async function abrirActividades(
    rol: ClaveRolBase = 'jefatura_auditoria',
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
    elPlan = plan(),
  ) {
    const servicio = servidor(rol, rutas, elPlan);
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    await screen.findByRole('table', { name: 'Actividades del plan' });
    return servicio;
  }

  it('lista cada actividad con su tipo, unidad, periodo y horas', async () => {
    await abrirActividades();
    const tabla = screen.getByRole('table', { name: 'Actividades del plan' });
    const normativa = within(tabla).getByText('N1').closest('tr') as HTMLElement;
    expect(normativa).toHaveTextContent('Normativa');
    expect(normativa).toHaveTextContent('Ene–feb y jul');
    expect(normativa).toHaveTextContent('300');
    const riesgo = within(tabla).getByText('Auditoría de crédito').closest('tr') as HTMLElement;
    expect(riesgo).toHaveTextContent('Basada en riesgo');
    expect(riesgo).toHaveTextContent('Mar–may');
    expect(riesgo).toHaveTextContent('120');
  });

  it('el Auditor también edita un borrador', async () => {
    await abrirActividades('auditor');
    expect(screen.getByRole('button', { name: 'Agregar actividad' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar U1' })).toBeInTheDocument();
  });

  it('en un plan aprobado no hay botones de edición', async () => {
    await abrirActividades('jefatura_auditoria', {}, plan({ estado: 'aprobado' }));
    expect(screen.queryByRole('button', { name: 'Agregar actividad' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar U1' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Agregar desde el catálogo normativo' }),
    ).not.toBeInTheDocument();
  });

  it('agrega una actividad con sus meses y las horas de cada persona', async () => {
    const { llamadas } = await abrirActividades('jefatura_auditoria', {
      [`POST ${BASE}/2027/actividades`]: { estado: 201, cuerpo: { datos: { id: 'act-9' } } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Agregar actividad' }));
    const modal = await screen.findByRole('dialog', { name: 'Nueva actividad' });
    await userEvent.type(within(modal).getByLabelText('Nombre de la actividad'), 'Auditoría de TI');
    await userEvent.selectOptions(within(modal).getByLabelText('Unidad auditable'), 'U4');
    await userEvent.click(within(modal).getByLabelText('Jun'));
    await userEvent.click(within(modal).getByLabelText('Jul'));
    await userEvent.type(within(modal).getByLabelText('A1 · Rosa Paredes'), '90');
    await userEvent.type(within(modal).getByLabelText('JA · Paola Vega'), '30');
    expect(within(modal).getByRole('status')).toHaveTextContent('Total: 120 h');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades`)[0]?.cuerpo).toEqual({
      nombre: 'Auditoría de TI',
      objetivo: '',
      tipo: 'basada_en_riesgo',
      codigoUnidad: 'U4',
      meses: [6, 7],
      textoPeriodo: null,
      solicitadaPor: null,
      fechaSolicitud: null,
      horas: [
        { integranteId: 'ja', horas: 30 },
        { integranteId: 'a1', horas: 90 },
      ],
    });
  });

  it('«Tomar los meses del texto» marca los meses del periodo escrito, y avisa si no lo entiende', async () => {
    await abrirActividades();
    await userEvent.click(screen.getByRole('button', { name: 'Agregar actividad' }));
    const modal = await screen.findByRole('dialog', { name: 'Nueva actividad' });
    const periodo = within(modal).getByLabelText('Periodo (texto)');
    await userEvent.type(periodo, 'Ene–feb y jul');
    await userEvent.click(within(modal).getByRole('button', { name: 'Tomar los meses del texto' }));
    expect(within(modal).getByLabelText('Ene')).toBeChecked();
    expect(within(modal).getByLabelText('Feb')).toBeChecked();
    expect(within(modal).getByLabelText('Jul')).toBeChecked();
    expect(within(modal).getByLabelText('Mar')).not.toBeChecked();
    expect(within(modal).getByText('Se marcaron: Ene–feb y jul.')).toBeInTheDocument();

    await userEvent.clear(periodo);
    await userEvent.type(periodo, 'Según calendario');
    await userEvent.click(within(modal).getByRole('button', { name: 'Tomar los meses del texto' }));
    expect(
      within(modal).getByText('No se entendió el periodo; marque los meses a mano.'),
    ).toBeInTheDocument();
    expect(within(modal).getByLabelText('Ene')).toBeChecked();
  });

  it('una solicitud de la dirección pide quién la hizo', async () => {
    await abrirActividades();
    await userEvent.click(screen.getByRole('button', { name: 'Agregar actividad' }));
    const modal = await screen.findByRole('dialog', { name: 'Nueva actividad' });
    expect(within(modal).queryByLabelText('Quién la solicitó')).not.toBeInTheDocument();
    await userEvent.selectOptions(
      within(modal).getByLabelText('Tipo de trabajo'),
      'solicitud_direccion',
    );
    expect(within(modal).getByLabelText('Quién la solicitó')).toBeInTheDocument();
    expect(within(modal).getByLabelText('Fecha de la solicitud')).toBeInTheDocument();
  });

  it('el error de validación de la API se explica con el nombre del campo', async () => {
    await abrirActividades('jefatura_auditoria', {
      [`POST ${BASE}/2027/actividades`]: {
        estado: 400,
        cuerpo: {
          error: {
            codigo: 'ERROR_VALIDACION',
            mensaje: 'x',
            campos: { codigoUnidad: 'REQUERIDO' },
          },
        },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Agregar actividad' }));
    const modal = await screen.findByRole('dialog', { name: 'Nueva actividad' });
    await userEvent.type(within(modal).getByLabelText('Nombre de la actividad'), 'Sin unidad');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    expect(await within(modal).findByRole('alert')).toHaveTextContent('Falta «Unidad auditable».');
  });

  it('edita una actividad enviando la versión vigente y precargando sus datos', async () => {
    const { llamadas } = await abrirActividades('jefatura_auditoria', {
      [`PATCH ${BASE}/2027/actividades/act-2`]: { estado: 204 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Editar U1' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar la actividad U1' });
    expect(within(modal).getByLabelText('Nombre de la actividad')).toHaveValue(
      'Auditoría de crédito',
    );
    expect(within(modal).getByLabelText('Mar')).toBeChecked();
    expect(within(modal).getByLabelText('A1 · Rosa Paredes')).toHaveValue('120');
    await userEvent.click(within(modal).getByLabelText('Jun'));
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PATCH ${BASE}/2027/actividades/act-2`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PATCH ${BASE}/2027/actividades/act-2`)[0]?.cuerpo).toMatchObject({
      version: 2,
      meses: [3, 4, 5, 6],
      codigoUnidad: 'U1',
      horas: [{ integranteId: 'a1', horas: 120 }],
    });
  });

  it('eliminar pide confirmación y manda el motivo si se escribió', async () => {
    const { llamadas } = await abrirActividades('jefatura_auditoria', {
      [`DELETE ${BASE}/2027/actividades/act-2`]: { estado: 204 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar U1' }));
    const dialogo = await screen.findByRole('alertdialog', { name: 'Eliminar la actividad U1' });
    await userEvent.type(within(dialogo).getByLabelText('Motivo (opcional)'), 'Duplicada');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `DELETE ${BASE}/2027/actividades/act-2`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `DELETE ${BASE}/2027/actividades/act-2`)[0]?.cuerpo).toEqual({
      motivo: 'Duplicada',
    });
  });
});

describe('catálogo normativo', () => {
  async function abrirCatalogo(rutas: Record<string, RespuestaFalsa> = {}) {
    const servicio = servidor('jefatura_auditoria', rutas);
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Agregar desde el catálogo normativo' }),
    );
    const modal = await screen.findByRole('dialog', { name: 'Catálogo de actividades normativas' });
    await within(modal).findByText('Conducta de mercado');
    return { ...servicio, modal };
  }

  it('muestra los meses que se entienden de cada periodicidad y marca las que ya están en el plan', async () => {
    const { modal } = await abrirCatalogo();
    expect(within(modal).getByText('Ya está en el plan (N1)')).toBeInTheDocument();
    expect(within(modal).getByLabelText('Elegir Revisión de EE. FF. para la SEPS')).toBeDisabled();
    const semestral = within(modal).getByText('Conducta de mercado').closest('li') as HTMLElement;
    expect(semestral).toHaveTextContent('Semestral');
    expect(semestral).toHaveTextContent('Jun y dic');
    expect(semestral).toHaveTextContent('200 h');
    const sinMeses = within(modal).getByText('Plan de recuperación').closest('li') as HTMLElement;
    expect(sinMeses).toHaveTextContent('No se entendió: marque los meses a mano');
  });

  it('agrega las elegidas y avisa cuántas se agregaron', async () => {
    const { llamadas, modal } = await abrirCatalogo({
      [`POST ${BASE}/2027/actividades/desde-catalogo`]: datos({ agregadas: ['N2'], omitidas: [] }),
    });
    const agregar = within(modal).getByRole('button', { name: 'Agregar al plan' });
    expect(agregar).toBeDisabled();
    await userEvent.click(within(modal).getByLabelText('Elegir Conducta de mercado'));
    await userEvent.click(within(modal).getByRole('button', { name: 'Agregar 1 al plan' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/desde-catalogo`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/desde-catalogo`)[0]?.cuerpo).toEqual({
      actividadesNormativasIds: ['cat-2'],
    });
    expect(await screen.findByText('Se agregó 1 actividad.')).toBeInTheDocument();
  });
});

describe('cronograma', () => {
  async function abrirCronograma(
    rol: ClaveRolBase = 'jefatura_auditoria',
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
    elPlan = plan(),
  ) {
    const servicio = servidor(rol, rutas, elPlan);
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Cronograma' }));
    await screen.findByRole('table', { name: 'Cronograma de actividades del plan' });
    return servicio;
  }

  it('dibuja una fila por actividad con el nivel de riesgo de su unidad', async () => {
    await abrirCronograma();
    const tabla = screen.getByRole('table', { name: 'Cronograma de actividades del plan' });
    expect(within(tabla).getAllByRole('row')).toHaveLength(3);
    const fila = within(tabla).getByText('Auditoría de crédito').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('Unidad U1 · Crítico');
    expect(within(fila).getByRole('button', { name: 'Quitar Mar de U1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(fila).getByRole('button', { name: 'Marcar Jun en U1' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const sinUnidad = within(tabla).getByText('Revisión de EE. FF. para la SEPS').closest('tr');
    expect(sinUnidad).toHaveTextContent('Sin unidad');
  });

  it('un clic en el mes lo marca con la versión vigente de la actividad', async () => {
    const { llamadas } = await abrirCronograma('jefatura_auditoria', {
      [`POST ${BASE}/2027/actividades/act-2/meses`]: { estado: 204 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Marcar Jun en U1' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/meses`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/meses`)[0]?.cuerpo).toEqual({
      mes: 6,
      activo: true,
      version: 2,
    });
  });

  it('un clic en un mes marcado lo quita', async () => {
    const { llamadas } = await abrirCronograma('jefatura_auditoria', {
      [`POST ${BASE}/2027/actividades/act-2/meses`]: { estado: 204 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Quitar Mar de U1' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/meses`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/meses`)[0]?.cuerpo).toEqual({
      mes: 3,
      activo: false,
      version: 2,
    });
  });

  it('un clic en el nombre abre la actividad para editarla', async () => {
    await abrirCronograma();
    await userEvent.click(screen.getByRole('button', { name: /U1 Auditoría de crédito/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Editar la actividad U1' }),
    ).toBeInTheDocument();
  });

  it('en un plan aprobado el cronograma es de solo lectura, pero se lee con texto', async () => {
    await abrirCronograma('jefatura_auditoria', {}, plan({ estado: 'aprobado' }));
    expect(screen.queryByRole('button', { name: /Marcar|Quitar/ })).not.toBeInTheDocument();
    expect(screen.getByText('U1 programada en Mar')).toBeInTheDocument();
  });
});
