import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { InformeReportable, RespuestaReporteInforme } from '@sigaud/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
const REPORTE = 'GET /api/v1/reportes/informes/informe-1';

const informes: InformeReportable[] = [
  {
    id: 'informe-1',
    codigo: 'INF2027-1',
    asunto: 'Revisión de tesorería',
    origen: 'INF',
    emitidoEn: '2027-01-05',
    hallazgos: 3,
  },
];

const reporte = (extra: Partial<RespuestaReporteInforme> = {}): RespuestaReporteInforme => ({
  generadoEn: '2027-03-10T15:00:00.000Z',
  generadoPor: 'Persona de Prueba',
  organizacion: 'COAC Horizonte Andino Ltda.',
  objetivo: 'Dar seguimiento a las recomendaciones del informe INF2027-1.',
  informe: {
    id: 'informe-1',
    codigo: 'INF2027-1',
    asunto: 'Revisión de tesorería',
    origen: 'INF',
    emitidoEn: '2027-01-05',
    actividad: null,
  },
  periodo: { desde: '2027-01-05', hasta: '2027-03-10', dias: 64 },
  indicadores: {
    total: 3,
    abiertos: 2,
    cerrados: 1,
    vencidos: 1,
    porVencer: 0,
    sinPlan: 1,
    avancePromedio: 40,
    reprogramadosDosOMas: 0,
    decisionesEstancadas: 0,
    cumplimientoDeFechas: {
      valor: 50,
      cumplen: 1,
      exigibles: 2,
      meta: 80,
      operador: '>=',
      semaforo: 'rojo',
    },
  },
  umbralDias: 15,
  porRiesgo: [
    { riesgo: 'alto', total: 1, abiertos: 1 },
    { riesgo: 'medio', total: 1, abiertos: 1 },
    { riesgo: 'bajo', total: 1, abiertos: 0 },
  ],
  porArea: [
    { nombre: 'Tesorería', total: 2, abiertos: 2, vencidos: 1 },
    { nombre: 'Crédito', total: 1, abiertos: 0, vencidos: 0 },
  ],
  hallazgos: [
    {
      id: 'h-1',
      codigo: 'INF2027-1-01',
      titulo: 'Conciliaciones atrasadas',
      riesgo: 'alto',
      area: 'Tesorería',
      estado: 'en_curso',
      alerta: 'vencido',
      fechaCompromiso: '2027-02-01',
      avance: 30,
      reprogramaciones: 0,
      diasVencido: 37,
      diasEnDecision: null,
    },
  ],
  resumen: ['El informe dejó 3 hallazgos: 1 cerrado (33 %) y 2 abiertos.'],
  conclusiones: ['1 hallazgo de riesgo alto sigue abierto (INF2027-1-01).'],
  recomendaciones: ['Pedir el plan de acción de INF2027-1-02 a las áreas responsables.'],
  ...extra,
});

async function abrirReporte(datos: RespuestaReporteInforme = reporte()) {
  instalarServidorFalso({
    [SESION]: respuestaSesion(sesionDe('gerencia')),
    [REPORTE]: { cuerpo: { datos } },
  });
  renderizarAplicacion('/reportes/informes/informe-1');
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Reporte del informe INF2027-1' }),
  ).toBeInTheDocument();
  return screen.getByRole('main');
}

describe('lista de reportes (RF-81)', () => {
  it('lista los informes emitidos y lleva al reporte de cada uno', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [LISTA]: { cuerpo: { datos: informes } },
      'GET /api/v1/planes': { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/reportes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Reportes' })).toBeInTheDocument();
    const enlace = await screen.findByRole('link', {
      name: 'Ver el reporte del informe INF2027-1',
    });
    expect(enlace).toHaveAttribute('href', '/reportes/informes/informe-1');
    expect(screen.getByText('Revisión de tesorería')).toBeInTheDocument();
  });

  it('sin informes emitidos lo dice y explica por qué', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [LISTA]: { cuerpo: { datos: [] } },
      'GET /api/v1/planes': { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/reportes');
    expect(await screen.findByText('Todavía no hay informes emitidos')).toBeInTheDocument();
  });

  it('el área auditada no tiene la opción ni entra por la dirección', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditado')) });
    renderizarAplicacion('/reportes');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Reportes' })).toBeNull();
  });

  it('si la lista falla, ofrece reintentar', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [LISTA]: errorApi(500, 'ERROR_INTERNO'),
      'GET /api/v1/planes': { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/reportes');
    expect(await screen.findByText('No se pudieron cargar los informes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});

describe('reporte por informe (RF-81)', () => {
  it('muestra objetivo, periodo, indicadores, conclusiones y recomendaciones', async () => {
    const principal = await abrirReporte();
    expect(
      within(principal).getByText(/Dar seguimiento a las recomendaciones/),
    ).toBeInTheDocument();
    expect(within(principal).getByText(/Del 5 ene 2027 al 10 mar 2027/)).toBeInTheDocument();
    expect(within(principal).getByText('50 %')).toBeInTheDocument();
    expect(within(principal).getByText(/Meta: ≥ 80 %/)).toBeInTheDocument();
    expect(
      within(principal).getByText('1 hallazgo de riesgo alto sigue abierto (INF2027-1-01).'),
    ).toBeInTheDocument();
    expect(
      within(principal).getByText(/Pedir el plan de acción de INF2027-1-02/),
    ).toBeInTheDocument();
    expect(within(principal).getByRole('link', { name: 'INF2027-1-01' })).toHaveAttribute(
      'href',
      '/hallazgos/h-1',
    );
    expect(within(principal).getByText(/no son opinión/)).toBeInTheDocument();
  });

  it('ofrece imprimir y descargar en Excel y PDF desde el servidor', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const principal = await abrirReporte();
    expect(within(principal).getByRole('link', { name: /Descargar Excel/ })).toHaveAttribute(
      'href',
      '/api/v1/reportes/informes/informe-1?formato=xlsx',
    );
    expect(within(principal).getByRole('link', { name: /Descargar PDF/ })).toHaveAttribute(
      'href',
      '/api/v1/reportes/informes/informe-1?formato=pdf',
    );
    await userEvent.click(within(principal).getByRole('button', { name: /Imprimir/ }));
    expect(imprimir).toHaveBeenCalledTimes(1);
    imprimir.mockRestore();
  });

  it('un informe sin hallazgos lo dice y no arma conclusiones', async () => {
    const principal = await abrirReporte(
      reporte({
        hallazgos: [],
        resumen: ['El informe no tiene hallazgos registrados.'],
        conclusiones: [],
        recomendaciones: [],
        porRiesgo: [],
        porArea: [],
        indicadores: { ...reporte().indicadores, total: 0, abiertos: 0, cerrados: 0, vencidos: 0 },
      }),
    );
    expect(
      within(principal).getAllByText('El informe no tiene hallazgos registrados.').length,
    ).toBeGreaterThan(0);
    expect(within(principal).queryByText('Conclusiones')).toBeNull();
  });

  it('un informe que no existe o no se puede ver da un mensaje claro, sin datos', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [REPORTE]: errorApi(404, 'NO_ENCONTRADO'),
    });
    renderizarAplicacion('/reportes/informes/informe-1');
    expect(await screen.findByText('No encontramos ese informe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Volver a reportes/ })).toHaveAttribute(
      'href',
      '/reportes',
    );
  });
});
