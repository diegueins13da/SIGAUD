import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IndicadorTablero, RespuestaTablero, RespuestaVistaHallazgos } from '@sigaud/shared';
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
const TABLERO = 'GET /api/v1/tablero';

const indicador = (
  extra: Partial<IndicadorTablero> & Pick<IndicadorTablero, 'clave'>,
): IndicadorTablero => ({
  valor: 0,
  unidad: 'cantidad',
  meta: null,
  operador: null,
  semaforo: 'sin_meta',
  anterior: null,
  anteriorEl: null,
  variacion: null,
  atencion: false,
  base: null,
  ...extra,
});

const tablero = (extra: Partial<RespuestaTablero> = {}): RespuestaTablero => ({
  generadoEn: '2027-03-10T15:00:00.000Z',
  hoy: '2027-03-10',
  origen: null,
  indicadores: [
    indicador({
      clave: 'abiertos',
      valor: 12,
      anterior: 15,
      anteriorEl: '2027-02-08',
      variacion: -3,
    }),
    indicador({ clave: 'vencidos', valor: 3, atencion: true }),
    indicador({
      clave: 'cumplimiento_fechas',
      valor: 60,
      unidad: 'porcentaje',
      meta: 80,
      operador: '>=',
      semaforo: 'rojo',
      base: { parte: 3, total: 5 },
    }),
    indicador({
      clave: 'paar_a_la_fecha',
      valor: 71,
      unidad: 'porcentaje',
      meta: 90,
      operador: '>=',
      semaforo: 'rojo',
      base: { parte: 5, total: 7 },
    }),
    indicador({
      clave: 'decisiones_estancadas',
      valor: 2,
      atencion: true,
      base: { parte: 2, total: 6 },
    }),
    indicador({ clave: 'riesgos_por_conocer', valor: 0 }),
  ],
  serieAbiertos: [
    { mes: '2026-10', abiertos: 9, vencidos: 0 },
    { mes: '2026-11', abiertos: 11, vencidos: 0 },
    { mes: '2026-12', abiertos: 13, vencidos: 0 },
    { mes: '2027-01', abiertos: 15, vencidos: 0 },
    { mes: '2027-02', abiertos: 14, vencidos: 0 },
    { mes: '2027-03', abiertos: 12, vencidos: 0 },
  ],
  decisiones: {
    total: 6,
    estancados: 2,
    umbralDias: 15,
    masAntiguoDias: 120,
    porEstado: [
      { estado: 'plan_por_aprobar_auditor', cantidad: 3, estancados: 2, masAntiguoDias: 120 },
      { estado: 'discrepancia', cantidad: 1, estancados: 0, masAntiguoDias: 4 },
    ],
  },
  porCargo: [
    { cargoId: 'a', nombre: 'Tesorería', abiertos: 6, vencidos: 3 },
    { cargoId: 'b', nombre: 'Crédito', abiertos: 6, vencidos: 0 },
  ],
  antiguedad: [
    { tramo: '1_30', cantidad: 2 },
    { tramo: '31_60', cantidad: 1 },
    { tramo: '61_90', cantidad: 0 },
    { tramo: 'mas_90', cantidad: 0 },
  ],
  paar: {
    anio: 2027,
    planificadasALaFecha: 7,
    ejecutadasDeEllas: 5,
    atrasadas: [{ codigo: 'U3', nombre: 'Tesorería', mes: 3 }],
    vigentes: 12,
    ejecutadasEnElAnio: 5,
  },
  distribucion: { enPlazo: 5, porVencer: 2, vencidos: 3, sinPlan: 4, cerrados: 6 },
  accion: {
    criticos: {
      total: 2,
      filas: [
        {
          id: 'h1',
          codigo: 'INF2027-1-01',
          titulo: 'Conciliaciones atrasadas',
          riesgo: 'alto',
          area: 'Tesorería',
          alerta: 'vencido',
          diasVencido: 32,
          motivo: 'vencido',
        },
        {
          id: 'h2',
          codigo: 'INF2027-1-02',
          titulo: 'Matriz sin actualizar',
          riesgo: 'alto',
          area: 'Crédito',
          alerta: 'sin_plan',
          diasVencido: 0,
          motivo: 'riesgo_alto_sin_plan',
        },
      ],
    },
    proximos: {
      total: 1,
      ventanaDias: 30,
      filas: [
        {
          id: 'h3',
          codigo: 'INF2027-1-03',
          titulo: 'Respaldos',
          riesgo: 'medio',
          area: 'TI',
          fechaCompromiso: '2027-03-20',
          diasRestantes: 10,
        },
      ],
    },
  },
  porInforme: [
    {
      id: 'i1',
      codigo: 'INF2027-1',
      asunto: 'Cartera',
      total: 5,
      cerrados: 2,
      vencidos: 1,
      enCurso: 2,
    },
  ],
  cobertura: {
    anio: 2027,
    niveles: [
      { nombre: 'Crítico', unidades: 2, ejecutadas: 1, programadas: 1, sinTrabajo: 0 },
      { nombre: 'Alto', unidades: 3, ejecutadas: 0, programadas: 2, sinTrabajo: 1 },
    ],
  },
  acuses: { total: 10, pendientes: 3, masAntiguoDias: 40 },
  informesEnProceso: {
    total: 2,
    masAntiguoDias: 53,
    porEtapa: [{ estado: 'en_revision', cantidad: 2, masAntiguoDias: 53 }],
  },
  riesgosAsumidos: { pendientesDeGerencia: 1, porConocer: 2, conocidos: 3 },
  satisfaccion: { respuestas: 4, minimoParaPublicar: 3, claridad: 4.5, utilidad: 4, conducta: 5 },
  ...extra,
});

async function abrir(rol: Parameters<typeof sesionDe>[0], datos: RespuestaTablero = tablero()) {
  instalarServidorFalso({
    [SESION]: respuestaSesion(sesionDe(rol)),
    [TABLERO]: { cuerpo: { datos } },
  });
  renderizarAplicacion('/dashboard');
  expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
  await screen.findByText('Cumplimiento Fechas');
  return screen.getByRole('main');
}

/** Abre una pestaña del dashboard por su nombre visible. */
async function irA(pestana: string): Promise<void> {
  await userEvent.click(screen.getByRole('tab', { name: pestana }));
}

const tarjeta = (principal: HTMLElement, nombre: string): HTMLElement => {
  const etiqueta = within(principal).getByText(nombre, {
    selector: '.dashboard__indicador-etiqueta',
  });
  const tarjetaDelIndicador = etiqueta.closest('[role="listitem"]');
  if (!(tarjetaDelIndicador instanceof HTMLElement)) throw new Error(`No hay tarjeta de ${nombre}`);
  return tarjetaDelIndicador;
};

describe('dashboard gerencial (RF-80)', () => {
  it('cada indicador dice cuánto vale, su meta, si la cumple y cómo cambió', async () => {
    const principal = await abrir('gerencia');
    const fechas = tarjeta(principal, 'Cumplimiento Fechas');
    expect(within(fechas).getByText('60 %')).toBeInTheDocument();
    expect(within(fechas).getByText(/Bajo la meta/)).toBeInTheDocument();
    expect(within(fechas).getByText(/Meta: ≥ 80 %/)).toBeInTheDocument();

    const abiertos = tarjeta(principal, 'Hallazgos abiertos');
    // Bajar los abiertos es una mejora: se muestra como favorable, con su flecha y su texto.
    expect(within(abiertos).getByText('Bajó 3 frente al 08/02/2027').closest('p')).toHaveClass(
      'indicador__variacion--favorable',
    );
  });

  it('lo que se compara con la fotografía mensual dice contra qué día, en puntos si es un porcentaje y favorable según el sentido', async () => {
    const datos = tablero();
    const comparados = datos.indicadores.map((fila) =>
      fila.clave === 'vencidos'
        ? { ...fila, valor: 3, anterior: 1, anteriorEl: '2027-03-01', variacion: 2 }
        : fila.clave === 'cumplimiento_fechas'
          ? { ...fila, valor: 60, anterior: 50, anteriorEl: '2027-03-01', variacion: 10 }
          : fila,
    );
    const principal = await abrir('gerencia', { ...datos, indicadores: comparados });
    // Más vencidos es peor; más cumplimiento es mejor.
    expect(
      within(tarjeta(principal, 'Vencidos')).getByText('Subió 2 frente al 01/03/2027').closest('p'),
    ).toHaveClass('indicador__variacion--desfavorable');
    expect(
      within(tarjeta(principal, 'Cumplimiento Fechas'))
        .getByText('Subió 10 puntos frente al 01/03/2027')
        .closest('p'),
    ).toHaveClass('indicador__variacion--favorable');
  });

  it('lo que requiere una acción lo dice con texto, no solo con color', async () => {
    const principal = await abrir('gerencia');
    expect(
      within(tarjeta(principal, 'Vencidos')).getByText('Requiere atención'),
    ).toBeInTheDocument();
    await irA('Decisiones');
    expect(
      within(tarjeta(screen.getByRole('main'), 'Riesgos por Conocer')).queryByText(
        'Requiere atención',
      ),
    ).toBeNull();
  });

  it('cada gráfico responde una pregunta escrita como su título', async () => {
    await abrir('gerencia');
    for (const pregunta of [
      '¿Dónde están los hallazgos abiertos?',
      '¿Mejoramos o empeoramos?',
      '¿Dónde se atascan los abiertos?',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: pregunta })).toBeInTheDocument();
    }
    await irA('PAAR y cobertura');
    const paar = screen.getByRole('img', { name: '¿El PAAR 2027 va al día?' });
    expect(paar).toHaveTextContent('Hechas: 5');
    await irA('Decisiones');
    expect(
      screen.getByRole('img', { name: '¿Dónde se detiene el seguimiento?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '¿En qué punto están los riesgos asumidos?' }),
    ).toBeInTheDocument();
    await irA('Hallazgos');
    expect(screen.getByRole('img', { name: '¿Hace cuánto vencieron?' })).toBeInTheDocument();
  });

  it('lo crítico y lo que vence pronto van arriba, con el motivo escrito y un enlace a cada hallazgo', async () => {
    await abrir('jefatura_auditoria');
    await irA('Hallazgos');
    const criticos = screen.getByRole('region', { name: 'Requiere acción hoy' });
    expect(within(criticos).getByText('Vencido hace 32 días')).toBeInTheDocument();
    expect(within(criticos).getByText('Riesgo alto, sin plan de acción')).toBeInTheDocument();
    expect(within(criticos).getByRole('link', { name: 'INF2027-1-01' })).toHaveAttribute(
      'href',
      '/hallazgos/h1',
    );
  });

  it('el avance de cada informe y la cobertura del plan se dicen con números, no solo con color', async () => {
    await abrir('gerencia');
    await irA('Informes');
    const informes = screen.getByRole('img', { name: '¿Cómo avanza cada informe?' });
    expect(informes).toHaveTextContent('INF2027-1');
    await irA('PAAR y cobertura');
    expect(
      screen.getByRole('img', { name: '¿El PAAR 2027 cubre lo más riesgoso?' }),
    ).toBeInTheDocument();
  });

  it('la pantalla principal no trae el detalle: cada vista se abre con su pestaña', async () => {
    await abrir('gerencia');
    expect(screen.getByRole('tab', { name: 'Resumen' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('¿Hace cuánto vencieron?')).toBeNull();
    await irA('Hallazgos');
    expect(screen.getByRole('tab', { name: 'Hallazgos' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('¿Hace cuánto vencieron?')).toBeInTheDocument();
  });

  it('todos los roles ven las mismas pestañas, en el mismo orden', async () => {
    await abrir('jefatura_auditoria');
    const pestanas = within(screen.getByRole('tablist', { name: 'Vistas del dashboard' }))
      .getAllByRole('tab')
      .map((pestana) => pestana.textContent);
    expect(pestanas).toEqual([
      'Resumen',
      'Hallazgos',
      'Plazos',
      'PAAR y cobertura',
      'Decisiones',
      'Informes',
    ]);
  });

  it('el estado general se escribe con las cifras de la pantalla', async () => {
    await abrir('gerencia');
    expect(
      screen.getByText(
        /indicadores con meta la cumplen\. Hay 3 hallazgos vencidos de 14 abiertos\./,
      ),
    ).toBeInTheDocument();
  });

  it('quien trabaja los borradores ve qué informes llevan días sin salir', async () => {
    await abrir('jefatura_auditoria');
    await irA('Informes');
    expect(
      screen.getByRole('heading', { level: 2, name: '¿Qué informes llevan días sin salir?' }),
    ).toBeInTheDocument();
  });

  it('la Gerencia no ve los informes sin emitir', async () => {
    await abrir('gerencia', tablero({ informesEnProceso: null }));
    await irA('Informes');
    expect(
      screen.queryByRole('heading', { level: 2, name: '¿Qué informes llevan días sin salir?' }),
    ).toBeNull();
  });

  it('los acuses pendientes dicen cuántos faltan y desde cuándo', async () => {
    await abrir('gerencia');
    await irA('Informes');
    const acuses = screen.getByRole('img', {
      name: '¿Falta que acusen recibo de los informes?',
    });
    expect(acuses).toHaveTextContent('Sin acuse: 3');
  });

  it('la sección de tiempos dice con cuántos casos sale cada cifra y marca la muestra insuficiente', async () => {
    const vista: RespuestaVistaHallazgos = {
      generadoEn: '2027-03-10T15:00:00.000Z',
      hoy: '2027-03-10',
      origen: null,
      distribucion: {
        porEstado: [{ estado: 'emitido', total: 4 }],
        porRiesgo: [
          { riesgo: 'alto', total: 3 },
          { riesgo: 'bajo', total: 1 },
        ],
      },
      minimoDeCasos: 3,
      parametros: {
        diasParaResponder: 10,
        plazoDeCierre: { alto: 90, medio: 180, bajo: 365 },
        metaCumplimiento: 80,
      },
      respuesta: [
        { nombre: 'Crédito', casos: 5, medianaDias: 18, suficiente: true, fueraDeMeta: true },
        { nombre: 'Tesorería', casos: 1, medianaDias: 4, suficiente: false, fueraDeMeta: false },
      ],
      cierre: [
        {
          riesgo: 'alto',
          casos: 4,
          medianaDias: 120,
          plazoMaximo: 90,
          fueraDelPlazo: 3,
          suficiente: true,
        },
        {
          riesgo: 'medio',
          casos: 0,
          medianaDias: null,
          plazoMaximo: 180,
          fueraDelPlazo: 0,
          suficiente: false,
        },
        {
          riesgo: 'bajo',
          casos: 1,
          medianaDias: 30,
          plazoMaximo: 365,
          fueraDelPlazo: 0,
          suficiente: false,
        },
      ],
      cumplimiento: [
        {
          clave: 'area:Crédito',
          nombre: 'Crédito',
          riesgo: null,
          exigibles: 4,
          cumplen: 1,
          porcentaje: 25,
          suficiente: true,
        },
      ],
      reprogramaciones: [
        { nombre: 'Crédito', emitidos: 5, reprogramados: 2, veces: 3, mayorCorrimientoDias: 125 },
      ],
      reincidencia: { reincidentes: 1, total: 8 },
      concentracion: [{ nombre: 'Crédito', alto: 2, medio: 1, bajo: 0, total: 3 }],
      conclusiones: [
        '1 área tarda más de 10 días, en mediana, en responder tras la emisión (Crédito).',
      ],
    };
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: { cuerpo: { datos: tablero() } },
      'GET /api/v1/tablero/hallazgos': { cuerpo: { datos: vista } },
    });
    renderizarAplicacion('/dashboard');
    await screen.findByText('Cumplimiento Fechas');
    await irA('Plazos');
    const respuesta = await screen.findByRole('img', { name: '¿Cuánto tardan en responder?' });
    expect(respuesta).toHaveTextContent('Crédito · 5 casos');
    expect(respuesta).toHaveTextContent('Tesorería · 1 caso');
    const cierre = screen.getByRole('img', { name: '¿Cuánto tardan en cerrar frente al plazo?' });
    expect(cierre).toHaveTextContent('Alto · 4 casos');
  });

  it('con pocas respuestas no publica la satisfacción y dice cuántas hay', async () => {
    await abrir(
      'gerencia',
      tablero({
        satisfaccion: {
          respuestas: 2,
          minimoParaPublicar: 3,
          claridad: null,
          utilidad: null,
          conducta: null,
        },
      }),
    );
    await irA('Informes');
    expect(
      screen.getByText('Satisfacción del auditado: se publica desde 3 respuestas; hay 2.'),
    ).toBeInTheDocument();
  });

  it('sin un plan del año lo dice en lugar de mostrar un porcentaje inventado', async () => {
    await abrir(
      'gerencia',
      tablero({
        paar: null,
        indicadores: tablero().indicadores.map((fila) =>
          fila.clave === 'paar_a_la_fecha'
            ? { ...fila, valor: null, semaforo: 'sin_dato', base: null }
            : fila,
        ),
      }),
    );
    expect(
      within(tarjeta(screen.getByRole('main'), 'PAAR a la fecha')).getByText('—'),
    ).toBeInTheDocument();
    await irA('PAAR y cobertura');
    expect(
      screen.getByText('Todavía no hay un plan aprobado o enviado para 2027.'),
    ).toBeInTheDocument();
  });

  it('sin hallazgos emitidos muestra un estado vacío', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: {
        cuerpo: {
          datos: tablero({
            indicadores: tablero().indicadores.map((fila) => ({
              ...fila,
              valor: 0,
              atencion: false,
              variacion: null,
            })),
            serieAbiertos: tablero().serieAbiertos.map((punto) => ({ ...punto, abiertos: 0 })),
          }),
        },
      },
    });
    renderizarAplicacion('/dashboard');
    expect(await screen.findByText('Sin Hallazgos Abiertos')).toBeInTheDocument();
  });

  it('el filtro por tipo de auditoría vuelve a pedir las cifras con ese origen', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: { cuerpo: { datos: tablero() } },
      'GET /api/v1/tablero?origen=INT': { cuerpo: { datos: tablero({ origen: 'INT' }) } },
    });
    renderizarAplicacion('/dashboard');
    await screen.findByText('Hallazgos abiertos');
    await userEvent.selectOptions(screen.getByLabelText('Tipo de auditoría'), 'INT');
    await screen.findAllByText('Hallazgos abiertos');
    expect(llamadas.map((llamada) => llamada.clave)).toContain('GET /api/v1/tablero?origen=INT');
  });

  it('si el servidor falla lo dice en lugar de dejar la pantalla en blanco', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: errorApi(500, 'ERROR_INTERNO'),
    });
    renderizarAplicacion('/dashboard');
    expect(await screen.findByText('Error al Calcular Dashboard')).toBeInTheDocument();
  });
});
