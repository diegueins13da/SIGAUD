import { screen, within } from '@testing-library/react';
import type { RespuestaReportePaar, RespuestaReporteVencidos } from '@sigaud/shared';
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
const LISTA = 'GET /api/v1/reportes/informes';
const PLANES = 'GET /api/v1/planes';
const VENCIDOS = 'GET /api/v1/reportes/vencidos';
const PAAR = 'GET /api/v1/reportes/paar/2027';
const plan = (anio: number) => ({
  anio,
  estado: 'aprobado',
  numeroActaAprobacion: null,
  enviadoEn: null,
  version: 1,
});

const vencidos = (extra: Partial<RespuestaReporteVencidos> = {}): RespuestaReporteVencidos => ({
  generadoEn: '2027-03-10T15:00:00.000Z',
  generadoPor: 'Persona de Prueba',
  organizacion: 'COAC Horizonte Andino Ltda.',
  objetivo: 'Mostrar qué está atrasado.',
  hoy: '2027-03-10',
  indicadores: {
    abiertos: 5,
    vencidos: 2,
    enEscalamiento: 1,
    alOrgano: 0,
    riesgoAlto: 1,
    reprogramadosTercerNivel: 0,
    verificacionesVencidas: 1,
    decisionesEstancadas: 1,
  },
  umbrales: { escalamientoDias: 30, organoDias: 90, decisionDias: 15 },
  tramos: [
    { tramo: '1_30', cantidad: 1 },
    { tramo: '31_60', cantidad: 1 },
    { tramo: '61_90', cantidad: 0 },
    { tramo: 'mas_90', cantidad: 0 },
  ],
  porArea: [{ nombre: 'Tesorería', vencidos: 2, abiertos: 3, masAntiguoDias: 45 }],
  vencidos: [
    {
      id: 'h-1',
      codigo: 'INF2027-1-01',
      informe: 'INF2027-1',
      titulo: 'Conciliaciones atrasadas',
      riesgo: 'alto',
      area: 'Tesorería',
      diasVencido: 45,
      tramo: '31_60',
      reprogramaciones: 1,
      fechaCompromiso: '2027-01-24',
      nivel: 'escalar',
      responsable: 'Gerencia y Jefatura de Auditoría',
      accion: 'Escalar el caso a Gerencia y Jefatura de Auditoría.',
    },
  ],
  verificaciones: [
    {
      hallazgo: 'INF2027-1-02',
      informe: 'INF2027-1',
      area: 'Crédito',
      venceEl: '2027-02-01',
      diasVencida: 37,
    },
  ],
  enEspera: [
    {
      id: 'h-3',
      codigo: 'INF2027-1-03',
      informe: 'INF2027-1',
      area: 'Crédito',
      estado: 'plan_por_aprobar_auditor',
      dias: 20,
    },
  ],
  resumen: [
    '2 hallazgos están vencidos de 5 abiertos; el más atrasado (INF2027-1-01) lleva 45 días.',
  ],
  conclusiones: ['1 hallazgo de riesgo alto está vencido (INF2027-1-01).'],
  recomendaciones: ['Escalar el caso INF2027-1-01 a Gerencia y Jefatura de Auditoría.'],
  ...extra,
});

describe('reporte de vencidos y escalamiento (R4)', () => {
  it('cada vencido dice quién actúa y cuál es la siguiente acción, con texto y no solo con color', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [VENCIDOS]: { cuerpo: { datos: vencidos() } },
    });
    renderizarAplicacion('/reportes/vencidos');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Vencidos y escalamiento' }),
    ).toBeInTheDocument();
    const principal = screen.getByRole('main');
    expect(
      within(principal).getByText(/Escalar el caso a Gerencia y Jefatura de Auditoría\./),
    ).toBeInTheDocument();
    expect(within(principal).getByText('Escalar')).toBeInTheDocument();
    expect(within(principal).getByText(/En escalamiento \(30 días o más\)/)).toBeInTheDocument();
    expect(within(principal).getByRole('link', { name: 'INF2027-1-01' })).toHaveAttribute(
      'href',
      '/hallazgos/h-1',
    );
    expect(within(principal).getByRole('link', { name: /Descargar PDF/ })).toHaveAttribute(
      'href',
      '/api/v1/reportes/vencidos?formato=pdf',
    );
  });

  it('sin vencidos lo dice y no dibuja gráficos vacíos', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [VENCIDOS]: {
        cuerpo: {
          datos: vencidos({
            vencidos: [],
            porArea: [],
            verificaciones: [],
            enEspera: [],
            resumen: ['No hay hallazgos vencidos.'],
            indicadores: { ...vencidos().indicadores, vencidos: 0, enEscalamiento: 0 },
          }),
        },
      },
    });
    renderizarAplicacion('/reportes/vencidos');
    expect(await screen.findByText('No hay hallazgos vencidos')).toBeInTheDocument();
    expect(screen.queryByText('Vencidos por antigüedad')).toBeNull();
  });

  it('el área auditada no entra por la dirección', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditado')) });
    renderizarAplicacion('/reportes/vencidos');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
  });
});

const paar = (extra: Partial<RespuestaReportePaar> = {}): RespuestaReportePaar => ({
  generadoEn: '2027-03-10T15:00:00.000Z',
  generadoPor: 'Persona de Prueba',
  organizacion: 'COAC Horizonte Andino Ltda.',
  objetivo: 'Dar seguimiento al plan anual de auditoría 2027.',
  anio: 2027,
  mes: 5,
  hoy: '2027-03-10',
  estadoPlan: 'aprobado',
  avance: {
    planificadas: 4,
    ejecutadas: 2,
    porcentaje: 50,
    meta: 80,
    operador: '>=',
    semaforo: 'rojo',
  },
  vigentes: 12,
  ejecutadasEnElAnio: 3,
  noPlanificadas: 1,
  porEstado: [{ estado: 'planificada', cantidad: 9 }],
  atrasadas: [
    {
      codigo: 'N2',
      nombre: 'Cartera',
      estado: 'planificada',
      mesInicio: 3,
      mesFin: 4,
      mesesDeAtraso: 1,
    },
  ],
  delMes: [{ codigo: 'U5', nombre: 'Tesorería', estado: 'en_ejecucion', mesInicio: 5, mesFin: 6 }],
  proximas: [],
  solicitudes: [
    {
      tipo: 'agregar',
      codigoActividad: null,
      motivo: 'Pedido de la Gerencia',
      solicitadaEl: '2027-02-01',
      diasEsperando: 37,
    },
  ],
  obligatoriasSinTrabajo: [
    { codigo: 'U1', nombre: 'Crédito', nivel: 'Crítico', justificada: false },
  ],
  resumen: ['A esta fecha 2 trabajos están ejecutados de 4 que ya debían estar terminados (50 %).'],
  conclusiones: ['El avance a la fecha (50 %) está por debajo de la meta de la cooperativa.'],
  recomendaciones: [
    'Resolver las solicitudes de cambio pendientes, empezando por las más antiguas.',
  ],
  ...extra,
});

describe('resumen mensual del PAAR (R3)', () => {
  it('muestra el avance contra lo que ya debía estar terminado y lo que está atrasado', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [PAAR]: { cuerpo: { datos: paar() } },
    });
    renderizarAplicacion('/reportes/paar/2027');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Resumen mensual del PAAR 2027' }),
    ).toBeInTheDocument();
    const principal = screen.getByRole('main');
    expect(within(principal).getByText('50 %')).toBeInTheDocument();
    expect(within(principal).getByText(/Meta: ≥ 80 %/)).toBeInTheDocument();
    expect(within(principal).getByText('Cartera')).toBeInTheDocument();
    expect(within(principal).getByText('Pedido de la Gerencia')).toBeInTheDocument();
    expect(
      within(principal).getAllByText('Unidades obligatorias sin trabajo').length,
    ).toBeGreaterThan(0);
    expect(within(principal).getByText('Sin justificar')).toBeInTheDocument();
    expect(within(principal).getByRole('link', { name: /Descargar Excel/ })).toHaveAttribute(
      'href',
      '/api/v1/reportes/paar/2027?mes=5&formato=xlsx',
    );
  });

  it('un plan que no existe da un mensaje claro', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [PAAR]: errorApi(404, 'NO_ENCONTRADO'),
    });
    renderizarAplicacion('/reportes/paar/2027');
    expect(await screen.findByText('No encontramos ese plan')).toBeInTheDocument();
  });

  it('el centro de reportes enlaza al plan más reciente que la persona puede ver', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [LISTA]: { cuerpo: { datos: [] } },
      [PLANES]: {
        cuerpo: { datos: [plan(2020), plan(2021), { ...plan(2999), estado: 'borrador' }] },
      },
    });
    renderizarAplicacion('/reportes');
    expect(await screen.findByRole('link', { name: /Resumen mensual del PAAR/ })).toHaveAttribute(
      'href',
      '/reportes/paar/2021',
    );
    expect(screen.getByRole('link', { name: /Vencidos y escalamiento/ })).toHaveAttribute(
      'href',
      '/reportes/vencidos',
    );
  });
});
