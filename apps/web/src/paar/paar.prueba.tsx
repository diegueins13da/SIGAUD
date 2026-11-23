import type {
  ClaveRolBase,
  RespuestaActividad,
  RespuestaCambioPlan,
  RespuestaCapacidad,
  RespuestaCatalogoNormativo,
  RespuestaIndicador,
  RespuestaMapaCalor,
  RespuestaPlan,
  RespuestaPrioridad,
  RespuestaSolicitudCambio,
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
    horasReales: null,
    diasTrabajoCampo: null,
    informeId: null,
    inicio: null,
    cambioPendiente: null,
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
    horasReales: null,
    diasTrabajoCampo: null,
    informeId: null,
    inicio: null,
    cambioPendiente: null,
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
    [`GET ${BASE}/2027/solicitudes-cambio`]: datos([]),
    [`GET ${BASE}/2027/indicadores`]: datos([]),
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

  it('«Eliminar» aparece solo en los borradores y solo para quien puede eliminarlos', async () => {
    servidor('auditor');
    const { unmount } = renderizarAplicacion('/paar');
    const tabla = await screen.findByRole('table', { name: 'Planes anuales de auditoría' });
    expect(within(tabla).getAllByRole('button', { name: /Eliminar el plan/ })).toHaveLength(1);
    expect(
      within(tabla).getByRole('button', { name: 'Eliminar el plan 2027' }),
    ).toBeInTheDocument();
    unmount();
    reiniciarEntorno();
    servidor('gerencia');
    renderizarAplicacion('/paar');
    const tablaGerencia = await screen.findByRole('table', { name: 'Planes anuales de auditoría' });
    expect(within(tablaGerencia).queryByRole('button', { name: /Eliminar el plan/ })).toBeNull();
  });

  it('elimina un borrador desde la lista tras confirmar', async () => {
    const { llamadas } = servidor('jefatura_auditoria', {
      [`DELETE ${BASE}/2027`]: { estado: 204 },
    });
    renderizarAplicacion('/paar');
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar el plan 2027' }));
    expect(await screen.findByText('Eliminar el plan 2027')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar plan' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `DELETE ${BASE}/2027`)).toHaveLength(1);
    });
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
      'Indicadores',
      'Cambios',
    ]);
  });

  it('cualquiera que ve el plan lo puede exportar a Excel y en resumen PDF (RF-22)', async () => {
    servidor('gerencia', {}, plan({ estado: 'aprobado' }));
    renderizarAplicacion('/paar/2027');
    await screen.findByRole('heading', { level: 1, name: 'PAAR 2027' });
    expect(screen.getByRole('link', { name: /Exportar a Excel/ })).toHaveAttribute(
      'href',
      '/api/v1/planes/2027/exportar?formato=xlsx',
    );
    expect(screen.getByRole('link', { name: /Resumen en PDF/ })).toHaveAttribute(
      'href',
      '/api/v1/planes/2027/exportar?formato=pdf',
    );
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

const SOLICITUD_PENDIENTE: RespuestaSolicitudCambio = {
  id: 'sol-1',
  tipo: 'modificar',
  estado: 'pendiente',
  actividadId: 'act-2',
  codigoActividad: 'U1',
  nombreActividad: 'Auditoría de crédito',
  datos: { meses: [3, 4, 5, 6] },
  motivo: 'Se amplía el alcance',
  solicitadoPor: 'Andrés Molina',
  solicitadoEn: '2027-03-01T15:00:00.000Z',
  resueltoPor: null,
  resueltoEn: null,
  motivoRechazo: null,
};

const ACTIVIDADES_CON_PENDIENTE: RespuestaActividad[] = ACTIVIDADES.map((actividad) =>
  actividad.codigo === 'U1'
    ? {
        ...actividad,
        cambioPendiente: {
          solicitudId: 'sol-1',
          tipo: 'modificar',
          motivo: 'Se amplía el alcance',
          solicitadoPor: 'Andrés Molina',
        },
      }
    : actividad,
);

describe('cambios al plan aprobado', () => {
  const APROBADO = plan({ estado: 'aprobado', numeroActaAprobacion: 'CV-001-2027' });

  async function abrirActividadesAprobado(
    rol: ClaveRolBase,
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
  ) {
    const servicio = servidor(
      rol,
      { [`GET ${BASE}/2027/solicitudes-cambio`]: datos([]), ...rutas },
      APROBADO,
    );
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    await screen.findByRole('table', { name: 'Actividades del plan' });
    return servicio;
  }

  it('el Auditor no edita directo: ve solo los botones para solicitar', async () => {
    await abrirActividadesAprobado('auditor');
    expect(screen.queryByRole('button', { name: 'Agregar actividad' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar U1' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Solicitar nueva actividad' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Solicitar cambio en U1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reprogramar U1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar U1' })).toBeInTheDocument();
  });

  it('Gerencia no puede pedir cambios', async () => {
    await abrirActividadesAprobado('gerencia');
    expect(
      screen.queryByRole('button', { name: 'Solicitar nueva actividad' }),
    ).not.toBeInTheDocument();
  });

  it('pedir una actividad nueva exige el motivo y envía la solicitud', async () => {
    const { llamadas } = await abrirActividadesAprobado('auditor', {
      [`POST ${BASE}/2027/solicitudes-cambio`]: {
        estado: 201,
        cuerpo: { datos: { id: 'sol-9', estado: 'pendiente' } },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Solicitar nueva actividad' }));
    const modal = await screen.findByRole('dialog', { name: 'Solicitar una nueva actividad' });
    await userEvent.type(within(modal).getByLabelText('Nombre de la actividad'), 'Revisión nueva');
    await userEvent.selectOptions(within(modal).getByLabelText('Tipo de trabajo'), 'continua');
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar solicitud' }));
    expect(await within(modal).findByRole('alert')).toHaveTextContent('Escriba el motivo.');
    expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)).toHaveLength(0);

    await userEvent.type(within(modal).getByLabelText('Motivo del cambio'), 'La Gerencia lo pidió');
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar solicitud' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)[0]?.cuerpo).toMatchObject({
      tipo: 'agregar',
      motivo: 'La Gerencia lo pidió',
      datos: { nombre: 'Revisión nueva', tipo: 'continua' },
    });
    expect(await screen.findByText('Solicitud enviada a la Jefatura.')).toBeInTheDocument();
  });

  it('pedir un cambio manda solo lo que cambió', async () => {
    const { llamadas } = await abrirActividadesAprobado('auditor', {
      [`POST ${BASE}/2027/solicitudes-cambio`]: {
        estado: 201,
        cuerpo: { datos: { id: 'sol-9', estado: 'pendiente' } },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Solicitar cambio en U1' }));
    const modal = await screen.findByRole('dialog', {
      name: 'Solicitar un cambio en la actividad U1',
    });
    await userEvent.click(within(modal).getByLabelText('Jun'));
    await userEvent.type(within(modal).getByLabelText('Motivo del cambio'), 'Se amplía');
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar solicitud' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)[0]?.cuerpo).toEqual({
      tipo: 'modificar',
      actividadId: 'act-2',
      motivo: 'Se amplía',
      datos: { meses: [3, 4, 5, 6] },
    });
  });

  it('la Jefatura ve «Aplicar el cambio»: lo que pide se aplica en el acto', async () => {
    const { llamadas } = await abrirActividadesAprobado('jefatura_auditoria', {
      [`POST ${BASE}/2027/solicitudes-cambio`]: {
        estado: 201,
        cuerpo: { datos: { id: 'sol-9', estado: 'aplicada' } },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar U1' }));
    const modal = await screen.findByRole('dialog', { name: 'Cancelar la actividad U1' });
    await userEvent.type(within(modal).getByLabelText('Motivo del cambio'), 'El área se fusionó');
    await userEvent.click(within(modal).getByRole('button', { name: 'Cancelar la actividad' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)[0]?.cuerpo).toEqual({
      tipo: 'cancelar',
      actividadId: 'act-2',
      motivo: 'El área se fusionó',
    });
    expect(await screen.findByText('Cambio aplicado.')).toBeInTheDocument();
  });

  it('reprogramar manda el mes de inicio elegido', async () => {
    const { llamadas } = await abrirActividadesAprobado('auditor', {
      [`POST ${BASE}/2027/solicitudes-cambio`]: {
        estado: 201,
        cuerpo: { datos: { id: 'sol-9', estado: 'pendiente' } },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Reprogramar U1' }));
    const modal = await screen.findByRole('dialog', { name: 'Reprogramar la actividad U1' });
    expect(modal).toHaveTextContent('Hoy está en Mar–may');
    await userEvent.selectOptions(within(modal).getByLabelText('Nuevo mes de inicio'), '7');
    await userEvent.type(within(modal).getByLabelText('Motivo del cambio'), 'Cambió el calendario');
    await userEvent.click(within(modal).getByRole('button', { name: 'Enviar solicitud' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio`)[0]?.cuerpo).toEqual({
      tipo: 'reprogramar',
      actividadId: 'act-2',
      motivo: 'Cambió el calendario',
      datos: { mesDestino: 7 },
    });
  });

  it('una actividad con un cambio por aprobar no admite otro y lo dice', async () => {
    await abrirActividadesAprobado('auditor', {
      [`GET ${BASE}/2027/actividades`]: datos(ACTIVIDADES_CON_PENDIENTE),
      [`GET ${BASE}/2027/solicitudes-cambio`]: datos([SOLICITUD_PENDIENTE]),
    });
    const tabla = screen.getByRole('table', { name: 'Actividades del plan' });
    const fila = within(tabla).getByText('Auditoría de crédito').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('Cambio por aprobar');
    expect(within(fila).getByRole('button', { name: 'Solicitar cambio en U1' })).toBeDisabled();
    expect(within(fila).getByRole('button', { name: 'Cancelar U1' })).toBeDisabled();
  });

  it('la Jefatura aprueba o rechaza desde el panel de solicitudes', async () => {
    const { llamadas } = await abrirActividadesAprobado('jefatura_auditoria', {
      [`GET ${BASE}/2027/actividades`]: datos(ACTIVIDADES_CON_PENDIENTE),
      [`GET ${BASE}/2027/solicitudes-cambio`]: datos([SOLICITUD_PENDIENTE]),
      [`POST ${BASE}/2027/solicitudes-cambio/sol-1/aprobar`]: { estado: 204 },
      [`POST ${BASE}/2027/solicitudes-cambio/sol-1/rechazar`]: { estado: 204 },
    });
    const panel = await screen.findByRole('table', { name: 'Solicitudes de cambio al plan' });
    const fila = within(panel).getByText('Se amplía el alcance').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('Andrés Molina');
    expect(fila).toHaveTextContent('Pendiente');

    await userEvent.click(within(fila).getByRole('button', { name: 'Aprobar' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio/sol-1/aprobar`),
      ).toHaveLength(1);
    });

    await userEvent.click(within(fila).getByRole('button', { name: 'Rechazar' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Rechazar la solicitud' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Rechazar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Escriba el motivo.');
    await userEvent.type(within(dialogo).getByLabelText('Motivo del rechazo'), 'No hay horas');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Rechazar' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio/sol-1/rechazar`),
      ).toHaveLength(1);
    });
    expect(
      llamadasA(llamadas, `POST ${BASE}/2027/solicitudes-cambio/sol-1/rechazar`)[0]?.cuerpo,
    ).toEqual({ motivo: 'No hay horas' });
  });

  it('el Auditor ve las solicitudes pero no los botones para resolverlas', async () => {
    await abrirActividadesAprobado('auditor', {
      [`GET ${BASE}/2027/actividades`]: datos(ACTIVIDADES_CON_PENDIENTE),
      [`GET ${BASE}/2027/solicitudes-cambio`]: datos([SOLICITUD_PENDIENTE]),
    });
    const panel = await screen.findByRole('table', { name: 'Solicitudes de cambio al plan' });
    expect(within(panel).queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument();
  });

  it('el cronograma raya lo que espera aprobación y lo dice con texto', async () => {
    servidor(
      'jefatura_auditoria',
      { [`GET ${BASE}/2027/actividades`]: datos(ACTIVIDADES_CON_PENDIENTE) },
      APROBADO,
    );
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Cronograma' }));
    const tabla = await screen.findByRole('table', { name: 'Cronograma de actividades del plan' });
    const fila = within(tabla).getByText('Auditoría de crédito').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('Cambio por aprobar');
    expect(fila.querySelector('.sg-cronograma__celda--pendiente')).not.toBeNull();
  });
});

describe('historial del plan', () => {
  const FILAS: RespuestaCambioPlan[] = [
    {
      id: 'c1',
      ocurridoEn: '2027-03-02T15:00:00.000Z',
      nombreActor: 'Paola Vega',
      rolActor: 'jefatura_auditoria',
      accion: 'actividad.modificada',
      objeto: 'Actividad U1 · meses',
      antes: 'Mar–may',
      despues: 'Mar–jun',
      motivo: 'Se amplía el alcance (solicitado por Andrés Molina)',
      faseBorrador: false,
      solicitudCambioId: 'sol-1',
    },
    {
      id: 'c2',
      ocurridoEn: '2027-01-10T15:00:00.000Z',
      nombreActor: 'Paola Vega',
      rolActor: 'jefatura_auditoria',
      accion: 'actividad.creada',
      objeto: 'Actividad U1',
      antes: null,
      despues: 'Auditoría de crédito · Mar–may',
      motivo: null,
      faseBorrador: true,
      solicitudCambioId: null,
    },
  ];

  async function abrirCambios(
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
  ) {
    const servicio = servidor('jefatura_auditoria', {
      [`GET ${BASE}/2027/cambios?pagina=1&tamanoPagina=20`]: {
        cuerpo: { datos: FILAS, pagina: 1, tamanoPagina: 20, total: 2 },
      },
      ...rutas,
    });
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Cambios' }));
    await screen.findByRole('table', { name: 'Historial de cambios del plan' });
    return servicio;
  }

  it('lista quién cambió qué, de qué a qué y con qué motivo', async () => {
    await abrirCambios();
    const tabla = screen.getByRole('table', { name: 'Historial de cambios del plan' });
    const filas = within(tabla).getAllByRole('row').slice(1);
    expect(filas).toHaveLength(2);
    expect(filas[0]).toHaveTextContent('Paola Vega');
    expect(filas[0]).toHaveTextContent('Actividad U1 · meses');
    expect(filas[0]).toHaveTextContent('Mar–may → Mar–jun');
    expect(filas[0]).toHaveTextContent('Se amplía el alcance (solicitado por Andrés Molina)');
    expect(filas[1]).toHaveTextContent('Borrador');
    expect(filas[1]).toHaveTextContent('Auditoría de crédito · Mar–may');
  });

  it('ofrece descargar el historial en CSV con el mismo filtro', async () => {
    await abrirCambios({
      [`GET ${BASE}/2027/cambios?pagina=1&tamanoPagina=20&fase=formal`]: {
        cuerpo: { datos: [FILAS[0]], pagina: 1, tamanoPagina: 20, total: 1 },
      },
    });
    expect(screen.getByRole('link', { name: /Descargar CSV/ })).toHaveAttribute(
      'href',
      '/api/v1/planes/2027/cambios?formato=csv',
    );
    await userEvent.selectOptions(screen.getByLabelText('Mostrar'), 'formal');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Descargar CSV/ })).toHaveAttribute(
        'href',
        '/api/v1/planes/2027/cambios?formato=csv&fase=formal',
      );
    });
    expect(await screen.findAllByRole('row')).toHaveLength(2);
  });

  it('pagina el historial', async () => {
    await abrirCambios({
      [`GET ${BASE}/2027/cambios?pagina=1&tamanoPagina=20`]: {
        cuerpo: { datos: FILAS, pagina: 1, tamanoPagina: 20, total: 45 },
      },
      [`GET ${BASE}/2027/cambios?pagina=2&tamanoPagina=20`]: {
        cuerpo: { datos: [FILAS[1]], pagina: 2, tamanoPagina: 20, total: 45 },
      },
    });
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument();
  });
});

const INDICADORES: RespuestaIndicador[] = [
  {
    clave: 'cumplimiento',
    nombre: 'Cumplimiento del PAAR',
    criterio: 'Trabajos terminados / planificados',
    operador: '>=',
    meta: 90,
    tipo: 'automatico',
    valor: 20,
    cumple: false,
    detalle: '1 de 5 trabajos',
    sinDato: null,
  },
  {
    clave: 'informes_30_dias',
    nombre: 'Informes emitidos ≤ 30 días',
    criterio: 'Informes emitidos dentro de 30 días',
    operador: '>=',
    meta: 90,
    tipo: 'automatico',
    valor: null,
    cumple: null,
    detalle: null,
    sinDato: 'requiere_informes',
  },
  {
    clave: 'personalizado_1',
    nombre: 'Satisfacción de los auditados',
    criterio: 'Encuestas con nota 4 o más',
    operador: '>=',
    meta: 80,
    tipo: 'manual',
    valor: 85,
    cumple: true,
    detalle: null,
    sinDato: null,
  },
];

const INICIO = {
  referenciaPrograma: 'Programa U1.pdf',
  cargoNotificado: 'Gerencia de Negocios',
  declaradaPor: 'Andrés Molina',
  declaradaEn: '2027-03-01T15:00:00.000Z',
  aprobadoPor: null,
  aprobadoEn: null,
  notaDevolucion: null,
};

describe('ejecución de actividades', () => {
  const APROBADO = plan({ estado: 'aprobado', numeroActaAprobacion: 'CV-001-2027' });
  const con = (estado: RespuestaActividad['estado'], extra: Partial<RespuestaActividad> = {}) =>
    ACTIVIDADES.map((actividad) =>
      actividad.codigo === 'U1' ? { ...actividad, estado, ...extra } : actividad,
    );

  async function abrir(
    rol: ClaveRolBase,
    actividades: RespuestaActividad[],
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
  ) {
    const servicio = servidor(
      rol,
      {
        [`GET ${BASE}/2027/actividades`]: datos(actividades),
        [`GET ${BASE}/2027/solicitudes-cambio`]: datos([]),
        'GET /api/v1/cargos': datos([
          { id: 'cargo-1', area: 'Gerencia de Negocios' },
          { id: 'cargo-2', area: 'Tecnología' },
        ]),
        ...rutas,
      },
      APROBADO,
    );
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    await screen.findByRole('table', { name: 'Actividades del plan' });
    return servicio;
  }

  it('cada actividad muestra su estado con texto', async () => {
    await abrir('jefatura_auditoria', con('en_ejecucion', { inicio: INICIO }));
    const tabla = screen.getByRole('table', { name: 'Actividades del plan' });
    const fila = within(tabla).getByText('Auditoría de crédito').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('En ejecución');
    expect(fila).toHaveTextContent(
      'Programa: Programa U1.pdf · Se notifica a Gerencia de Negocios',
    );
    expect(
      within(tabla).getByText('Revisión de EE. FF. para la SEPS').closest('tr'),
    ).toHaveTextContent('Planificada');
  });

  it('el borrador no tiene estado de ejecución', async () => {
    servidor('jefatura_auditoria');
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    const tabla = await screen.findByRole('table', { name: 'Actividades del plan' });
    expect(within(tabla).queryByText('Planificada')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar U1' })).not.toBeInTheDocument();
  });

  it('iniciar pide programa, área y declaración; con un conflicto no se puede', async () => {
    const { llamadas } = await abrir('auditor', con('planificada'), {
      [`POST ${BASE}/2027/actividades/act-2/iniciar`]: datos({ estado: 'inicio_por_aprobar' }),
    });
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar U1' }));
    const modal = await screen.findByRole('dialog', { name: 'Iniciar el trabajo U1' });
    const iniciar = within(modal).getByRole('button', { name: 'Iniciar' });
    expect(iniciar).toBeDisabled();

    await userEvent.type(within(modal).getByLabelText('Programa de auditoría'), 'Programa U1.pdf');
    await userEvent.selectOptions(
      within(modal).getByLabelText('Área a la que se notifica'),
      'cargo-1',
    );
    await userEvent.selectOptions(
      within(modal).getByLabelText('Declaración de independencia'),
      'conflicto',
    );
    expect(iniciar).toBeDisabled();
    expect(within(modal).getByRole('alert')).toHaveTextContent(
      'Con un posible conflicto de interés',
    );

    await userEvent.selectOptions(
      within(modal).getByLabelText('Declaración de independencia'),
      'sin_conflicto',
    );
    expect(iniciar).toBeEnabled();
    await userEvent.click(iniciar);
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/iniciar`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/iniciar`)[0]?.cuerpo).toEqual({
      referenciaPrograma: 'Programa U1.pdf',
      cargoNotificadoId: 'cargo-1',
      independencia: true,
    });
    expect(
      await screen.findByText('Trabajo registrado. La Jefatura debe aprobar el programa.'),
    ).toBeInTheDocument();
  });

  it('la Jefatura aprueba o devuelve el programa que inició un Auditor', async () => {
    const { llamadas } = await abrir(
      'jefatura_auditoria',
      con('inicio_por_aprobar', { inicio: INICIO }),
      {
        [`POST ${BASE}/2027/actividades/act-2/iniciar/aprobar`]: { estado: 204 },
        [`POST ${BASE}/2027/actividades/act-2/iniciar/devolver`]: { estado: 204 },
      },
    );
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar el programa de U1' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/iniciar/aprobar`),
      ).toHaveLength(1);
    });

    await userEvent.click(screen.getByRole('button', { name: 'Devolver el programa de U1' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Devolver el programa de U1' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Devolver el programa de' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Escriba el motivo.');
    await userEvent.type(
      within(dialogo).getByLabelText('Nota para quien lo inició'),
      'Falta el alcance',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Devolver el programa de' }));
    await waitFor(() => {
      expect(
        llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/iniciar/devolver`),
      ).toHaveLength(1);
    });
    expect(
      llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/iniciar/devolver`)[0]?.cuerpo,
    ).toEqual({ nota: 'Falta el alcance' });
  });

  it('el Auditor no ve cómo aprobar programas', async () => {
    await abrir('auditor', con('inicio_por_aprobar', { inicio: INICIO }));
    expect(
      screen.queryByRole('button', { name: 'Aprobar el programa de U1' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revertir el inicio de U1' })).toBeInTheDocument();
  });

  it('cerrar pide las horas reales', async () => {
    const { llamadas } = await abrir('auditor', con('en_ejecucion', { inicio: INICIO }), {
      [`POST ${BASE}/2027/actividades/act-2/cerrar`]: { estado: 204 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar trabajo U1' }));
    const modal = await screen.findByRole('dialog', { name: 'Cerrar el trabajo U1' });
    expect(modal).toHaveTextContent('Estaban planificadas 120 h');
    await userEvent.click(within(modal).getByRole('button', { name: 'Cerrar trabajo' }));
    expect(await within(modal).findByRole('alert')).toHaveTextContent('Escriba las horas reales');
    await userEvent.type(within(modal).getByLabelText('Horas reales'), '135');
    await userEvent.type(within(modal).getByLabelText('Días de trabajo de campo'), '9');
    await userEvent.click(within(modal).getByRole('button', { name: 'Cerrar trabajo' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/cerrar`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/cerrar`)[0]?.cuerpo).toEqual({
      horasReales: 135,
      diasTrabajoCampo: 9,
    });
  });

  it('un trabajo ejecutado se puede reabrir con un motivo y muestra sus horas reales', async () => {
    const { llamadas } = await abrir(
      'jefatura_auditoria',
      con('ejecutada', { inicio: INICIO, horasReales: 135 }),
      { [`POST ${BASE}/2027/actividades/act-2/reabrir`]: { estado: 204 } },
    );
    const fila = screen.getByText('Auditoría de crédito').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('Horas reales: 135 h (planificadas 120 h)');
    await userEvent.click(screen.getByRole('button', { name: 'Reabrir U1' }));
    const dialogo = await screen.findByRole('alertdialog', { name: 'Reabrir el trabajo U1' });
    await userEvent.type(
      within(dialogo).getByLabelText('Motivo (opcional)'),
      'Faltaba una revisión',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reabrir' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/reabrir`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `POST ${BASE}/2027/actividades/act-2/reabrir`)[0]?.cuerpo).toEqual({
      motivo: 'Faltaba una revisión',
    });
  });

  it('una actividad con un cambio por aprobar no se inicia', async () => {
    await abrir(
      'jefatura_auditoria',
      ACTIVIDADES.map((actividad) =>
        actividad.codigo === 'U1'
          ? {
              ...actividad,
              cambioPendiente: {
                solicitudId: 'sol-1',
                tipo: 'cancelar' as const,
                motivo: 'x',
                solicitadoPor: 'Andrés Molina',
              },
            }
          : actividad,
      ),
    );
    expect(screen.queryByRole('button', { name: 'Iniciar U1' })).not.toBeInTheDocument();
  });
});

describe('indicadores', () => {
  async function abrirIndicadores(
    rol: ClaveRolBase,
    rutas: Record<string, RespuestaFalsa | ((c: unknown) => RespuestaFalsa)> = {},
  ) {
    const servicio = servidor(rol, {
      [`GET ${BASE}/2027/indicadores`]: datos(INDICADORES),
      ...rutas,
    });
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Indicadores' }));
    await screen.findByRole('table', { name: 'Indicadores del plan' });
    return servicio;
  }

  it('muestra cada indicador con su meta, su valor y si cumple, con texto', async () => {
    await abrirIndicadores('jefatura_auditoria');
    const tabla = screen.getByRole('table', { name: 'Indicadores del plan' });
    const cumplimiento = within(tabla)
      .getByText('Cumplimiento del PAAR')
      .closest('tr') as HTMLElement;
    expect(cumplimiento).toHaveTextContent('>= 90');
    expect(cumplimiento).toHaveTextContent('20');
    expect(cumplimiento).toHaveTextContent('No cumple');
    expect(cumplimiento).toHaveTextContent('1 de 5 trabajos');
    const manual = within(tabla)
      .getByText('Satisfacción de los auditados')
      .closest('tr') as HTMLElement;
    expect(manual).toHaveTextContent('Cumple la meta');
  });

  it('lo que no se puede medir aún dice por qué, en vez de mostrar un número inventado', async () => {
    await abrirIndicadores('jefatura_auditoria');
    const fila = screen.getByText('Informes emitidos ≤ 30 días').closest('tr') as HTMLElement;
    expect(fila).toHaveTextContent('Sin dato');
    expect(fila).toHaveTextContent('Se calculará con los informes de auditoría.');
  });

  it('la Jefatura registra el valor de un indicador manual', async () => {
    const { llamadas } = await abrirIndicadores('jefatura_auditoria', {
      [`PUT ${BASE}/2027/indicadores/personalizado_1`]: { estado: 204 },
    });
    // Solo el indicador manual ofrece registrar.
    await userEvent.click(screen.getByRole('button', { name: 'Registrar valor' }));
    const modal = await screen.findByRole('dialog', {
      name: 'Registrar: Satisfacción de los auditados',
    });
    expect(modal).toHaveTextContent('La meta es >= 80.');
    const campo = within(modal).getByLabelText('Valor');
    expect(campo).toHaveValue('85');
    await userEvent.clear(campo);
    await userEvent.type(campo, 'abc');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    expect(await within(modal).findByRole('alert')).toHaveTextContent('número entero');
    await userEvent.clear(campo);
    await userEvent.type(campo, '90');
    await userEvent.click(within(modal).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(llamadasA(llamadas, `PUT ${BASE}/2027/indicadores/personalizado_1`)).toHaveLength(1);
    });
    expect(llamadasA(llamadas, `PUT ${BASE}/2027/indicadores/personalizado_1`)[0]?.cuerpo).toEqual({
      valor: 90,
    });
  });

  it('el Auditor ve los indicadores pero no puede registrar valores', async () => {
    await abrirIndicadores('auditor');
    expect(screen.queryByRole('button', { name: 'Registrar valor' })).not.toBeInTheDocument();
  });
});

describe('importar el plan (RF-14)', () => {
  const vistaPrevia = (extra: object = {}) => ({
    importacionId: 'imp-1',
    modo: 'actividades',
    anio: 2027,
    nombreArchivo: 'trabajos.csv',
    planExiste: true,
    unidades: [],
    actividades: [
      {
        tipo: 'basada_en_riesgo',
        codigoUnidad: 'U1',
        nombre: 'Crédito nuevo',
        meses: [7, 8],
        textoPeriodo: null,
        horas: [{ codigo: 'JA', horas: 40 }],
        totalHoras: 40,
        repetida: false,
      },
      {
        tipo: 'normativa',
        codigoUnidad: null,
        nombre: 'Plan de recuperación',
        meses: [],
        textoPeriodo: 'Según calendario SEPS',
        horas: [{ codigo: 'JA', horas: 250 }],
        totalHoras: 250,
        repetida: true,
      },
    ],
    advertencias: [
      {
        codigo: 'SIN_MESES',
        mensaje:
          '«Plan de recuperación» no tiene meses en el cronograma: márquelos a mano después de importar.',
        hoja: null,
        fila: null,
        omitida: false,
      },
      {
        codigo: 'UNIDAD_DESCONOCIDA',
        mensaje: 'El trabajo «Huérfano» usa la unidad U9, que no está en la matriz: no se importa.',
        hoja: 'Trabajos',
        fila: 9,
        omitida: true,
      },
    ],
    filasCronograma: 0,
    resumen: {
      unidades: 0,
      actividades: 2,
      horasTotales: 290,
      sinMeses: 1,
      repetidas: 1,
      omitidas: 1,
      trae: { capacidad: false, contexto: false, objetivos: 0, brechas: 0, horasAdicionales: 0 },
    },
    ...extra,
  });

  it('muestra qué traería el archivo, con sus advertencias, y solo guarda al confirmar', async () => {
    const { llamadas } = servidor('auditor', {
      'POST /api/v1/importaciones/plan': datos(vistaPrevia()),
      'POST /api/v1/importaciones/imp-1/confirmar': datos({
        anio: 2027,
        planCreado: false,
        unidadesCreadas: 0,
        unidadesOmitidas: 0,
        actividadesCreadas: 1,
        actividadesOmitidas: 1,
      }),
    });
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Importar desde Excel o CSV' }),
    );
    const dialogo = await screen.findByRole('dialog');
    const archivo = new File(['Código;Trabajo', 'U1;Crédito nuevo'], 'trabajos.csv', {
      type: 'text/csv',
    });
    await userEvent.upload(within(dialogo).getByLabelText('Archivo del plan'), archivo);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Ver qué traería' }));
    expect(await within(dialogo).findByText('Esto es lo que se importaría')).toBeInTheDocument();
    expect(within(dialogo).getByText(/usa la unidad U9/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/no tiene meses en el cronograma/)).toBeInTheDocument();
    expect(within(dialogo).getByText('Ya está')).toBeInTheDocument();
    // Hasta confirmar no se guarda nada.
    expect(llamadasA(llamadas, 'POST /api/v1/importaciones/imp-1/confirmar')).toHaveLength(0);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Importar' }));
    expect(
      await screen.findByText(/Importación lista: 1 trabajos y 0 unidades/),
    ).toBeInTheDocument();
    expect(
      llamadasA(llamadas, 'POST /api/v1/importaciones/imp-1/confirmar')[0]?.cuerpo,
    ).toMatchObject({
      anioDestino: 2027,
      estrategia: 'omitir_repetidas',
    });
  });

  it('un archivo con un problema lo explica en la misma ventana', async () => {
    servidor('auditor', {
      'POST /api/v1/importaciones/plan': {
        estado: 422,
        cuerpo: { error: { codigo: 'ARCHIVO_NO_LEGIBLE', mensaje: 'x', detalles: {} } },
      },
    });
    renderizarAplicacion('/paar/2027');
    await userEvent.click(await screen.findByRole('tab', { name: 'Actividades' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Importar desde Excel o CSV' }),
    );
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Ver qué traería' }));
    expect(await within(dialogo).findByText('Elija primero el archivo.')).toBeInTheDocument();
    await userEvent.upload(
      within(dialogo).getByLabelText('Archivo del plan'),
      new File(['x'], 'raro.csv', { type: 'text/csv' }),
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Ver qué traería' }));
    expect(await within(dialogo).findByText(/No se pudo leer el archivo/)).toBeInTheDocument();
  });

  it('«Nuevo plan» ofrece importar el libro de Excel y abre el paso de elegir el archivo', async () => {
    servidor('jefatura_auditoria');
    renderizarAplicacion('/paar');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo plan' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.selectOptions(within(dialogo).getByLabelText('Cómo empezar'), 'importacion');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Elegir el archivo' }));
    expect(
      await screen.findByRole('heading', { name: /Importar el plan \d{4} desde Excel/ }),
    ).toBeInTheDocument();
  });
});
