import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RespuestaTablero } from '@sigaud/shared';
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

const tablero = (extra: Partial<RespuestaTablero> = {}): RespuestaTablero => ({
  generadoEn: '2027-03-10T15:00:00.000Z',
  hoy: '2027-03-10',
  origen: null,
  indicadores: {
    abiertos: 12,
    vencidos: 3,
    porVencer: 2,
    sinPlan: 4,
    completados: 5,
    riesgosAsumidos: 1,
  },
  porEstado: [
    { estado: 'esperando_respuesta', cantidad: 4 },
    { estado: 'en_curso', cantidad: 8 },
  ],
  porRiesgo: [
    { riesgo: 'alto', cantidad: 5 },
    { riesgo: 'bajo', cantidad: 7 },
  ],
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
  recomendacionesEnPlazo: { cumplen: 9, total: 12, porcentaje: 75 },
  riesgosAsumidos: { pendientesDeGerencia: 1, porConocer: 2, conocidos: 3 },
  tendencia: [
    { mes: '2026-12', nuevos: 1, cerrados: 0 },
    { mes: '2027-01', nuevos: 4, cerrados: 1 },
    { mes: '2027-02', nuevos: 2, cerrados: 2 },
    { mes: '2027-03', nuevos: 5, cerrados: 2 },
  ],
  cumplimientoPaar: { anio: 2027, ejecutados: 3, vigentes: 10, porcentaje: 30 },
  satisfaccion: {
    respuestas: 4,
    minimoParaPublicar: 3,
    claridad: 4.5,
    utilidad: 4,
    conducta: 5,
  },
  ...extra,
});

describe('dashboard gerencial (RF-80)', () => {
  it('muestra las cifras de cabecera y cada gráfico con su pregunta como título', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: { cuerpo: { datos: tablero() } },
    });
    renderizarAplicacion('/dashboard');
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(
      await screen.findByText('Hallazgos de los informes emitidos, al 10/03/2027.'),
    ).toBeInTheDocument();

    const cifras = screen.getAllByRole('listitem').length;
    expect(cifras).toBeGreaterThan(0);
    const principal = screen.getByRole('main');
    expect(within(principal).getByText('Hallazgos abiertos').nextElementSibling).toHaveTextContent(
      '12',
    );
    expect(within(principal).getByText('Vencidos').nextElementSibling).toHaveTextContent('3');
    expect(
      within(principal).getByText('Recomendaciones en plazo').nextElementSibling,
    ).toHaveTextContent('75 %');
    expect(
      within(principal).getByText('Cumplimiento del PAAR 2027').nextElementSibling,
    ).toHaveTextContent('30 %');
    expect(
      within(principal).getByText('Satisfacción del auditado').nextElementSibling,
    ).toHaveTextContent('4,5 / 5');

    for (const pregunta of [
      '¿En qué punto está cada hallazgo abierto?',
      '¿Qué riesgo concentran los hallazgos abiertos?',
      '¿Qué áreas acumulan hallazgos vencidos?',
      '¿Hace cuánto vencieron?',
      '¿Se cierran más hallazgos de los que aparecen?',
      '¿En qué punto están los riesgos asumidos?',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: pregunta })).toBeInTheDocument();
    }
    const areas = screen.getByRole('region', { name: '¿Qué áreas acumulan hallazgos vencidos?' });
    expect(within(areas).getByText('Tesorería')).toBeInTheDocument();
    expect(within(areas).getByText(/abiertos, 3 vencidos/)).toBeInTheDocument();
  });

  it('con pocas respuestas no publica la satisfacción y dice cuántas hay', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: {
        cuerpo: {
          datos: tablero({
            satisfaccion: {
              respuestas: 2,
              minimoParaPublicar: 3,
              claridad: null,
              utilidad: null,
              conducta: null,
            },
          }),
        },
      },
    });
    renderizarAplicacion('/dashboard');
    expect(await screen.findByText('Se publica desde 3 respuestas; hay 2.')).toBeInTheDocument();
  });

  it('sin hallazgos emitidos muestra un estado vacío', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [TABLERO]: {
        cuerpo: {
          datos: tablero({
            indicadores: {
              abiertos: 0,
              vencidos: 0,
              porVencer: 0,
              sinPlan: 0,
              completados: 0,
              riesgosAsumidos: 0,
            },
            porEstado: [],
            porRiesgo: [],
            porCargo: [],
          }),
        },
      },
    });
    renderizarAplicacion('/dashboard');
    expect(await screen.findByText('Todavía no hay hallazgos que mostrar')).toBeInTheDocument();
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
    expect(await screen.findByText('No pudimos calcular el dashboard')).toBeInTheDocument();
  });
});
