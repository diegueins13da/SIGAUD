import type { RespuestaPanelArea } from '@sigaud/shared';
import { screen, within } from '@testing-library/react';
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
const PANEL = 'GET /api/v1/tablero/mi-area';

const panel = (extra: Partial<RespuestaPanelArea> = {}): RespuestaPanelArea => ({
  areas: ['Contador General'],
  conteos: {
    abiertos: 4,
    vencidos: 1,
    porVencer: 1,
    sinPlan: 1,
    completados: 3,
    riesgosAsumidos: 0,
  },
  porEstado: [
    { estado: 'en_curso', cantidad: 3 },
    { estado: 'esperando_respuesta', cantidad: 1 },
  ],
  porRiesgo: [
    { riesgo: 'alto', cantidad: 2 },
    { riesgo: 'medio', cantidad: 1 },
    { riesgo: 'bajo', cantidad: 1 },
  ],
  proximos: [
    {
      id: 'h1',
      codigo: 'INF2026-1-02',
      titulo: 'Conciliaciones sin revisar',
      riesgo: 'alto',
      estado: 'en_curso',
      fechaCompromiso: '2027-03-01',
      diasRestantes: -9,
      alerta: 'vencido',
    },
    {
      id: 'h2',
      codigo: 'INF2026-1-03',
      titulo: 'Accesos genéricos',
      riesgo: 'medio',
      estado: 'en_curso',
      fechaCompromiso: '2027-03-15',
      diasRestantes: 5,
      alerta: 'por_vencer',
    },
  ],
  porResponder: [
    {
      id: 'h3',
      codigo: 'INF2026-2-01',
      titulo: 'Respaldos sin probar',
      riesgo: 'bajo',
      estado: 'esperando_respuesta',
      fechaCompromiso: null,
      diasRestantes: null,
      alerta: 'sin_plan',
      diasEsperando: 20,
    },
  ],
  cumplimiento: { completados: 3, aTiempo: 2, porcentaje: 67 },
  reprogramaciones: { hallazgos: 1, total: 2 },
  ...extra,
});

describe('mi panel (Auditado)', () => {
  it('es la pantalla de entrada del Auditado y resume su área', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [PANEL]: { cuerpo: { datos: panel() } },
    });
    renderizarAplicacion('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi panel' })).toBeInTheDocument();
    expect(await screen.findByText(/Contador General/)).toBeInTheDocument();
    const resumen = screen.getByRole('list', { name: 'Resumen de los hallazgos de su área' });
    expect(within(resumen).getByText('Vencidos').closest('[role=listitem]')).toHaveTextContent('1');
    expect(within(resumen).getByText('Por responder')).toBeInTheDocument();
    expect(screen.getByText('vencido hace 9 días', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('faltan 5 días', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/espera su respuesta hace 20 días/)).toBeInTheDocument();
    expect(screen.getByText('67 %')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'INF2026-1-02' })).toHaveAttribute(
      'href',
      '/hallazgos/h1',
    );
  });

  it('no ofrece acciones que cambien datos: es solo de lectura', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [PANEL]: { cuerpo: { datos: panel() } },
    });
    renderizarAplicacion('/mi-panel');
    await screen.findByRole('heading', { level: 1, name: 'Mi panel' });
    expect(screen.queryByRole('button', { name: /Guardar|Eliminar|Aprobar|Enviar/ })).toBeNull();
  });

  it('sin hallazgos lo explica', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [PANEL]: {
        cuerpo: {
          datos: panel({
            conteos: {
              abiertos: 0,
              vencidos: 0,
              porVencer: 0,
              sinPlan: 0,
              completados: 0,
              riesgosAsumidos: 0,
            },
            proximos: [],
            porResponder: [],
            porEstado: [],
          }),
        },
      },
    });
    renderizarAplicacion('/mi-panel');
    expect(await screen.findByText('Su área no tiene hallazgos')).toBeInTheDocument();
  });

  it('el Auditado no ve el dashboard gerencial y la Gerencia no ve «Mi panel»', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [PANEL]: { cuerpo: { datos: panel() } },
    });
    const { unmount } = renderizarAplicacion('/mi-panel');
    await screen.findByRole('heading', { level: 1, name: 'Mi panel' });
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull();
    unmount();
    reiniciarEntorno();
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('gerencia')) });
    renderizarAplicacion('/dashboard');
    await screen.findByRole('link', { name: 'Dashboard' });
    expect(screen.queryByRole('link', { name: 'Mi panel' })).toBeNull();
  });

  it('si falla la carga, lo dice', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [PANEL]: errorApi(500, 'ERROR_INTERNO'),
    });
    renderizarAplicacion('/mi-panel');
    expect(await screen.findByText('No se pudo cargar su panel.')).toBeInTheDocument();
  });
});
