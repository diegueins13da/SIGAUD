import type { ItemBandeja, ResumenPersonal } from '@sigaud/shared';
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
} from '../soporte-pruebas/entorno';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';
const BANDEJA = 'GET /api/v1/bandeja';
const RESUMEN = 'GET /api/v1/bandeja/resumen';
const LISTA_DE_HALLAZGOS = 'GET /api/v1/hallazgos?pagina=1&tamanoPagina=20';
const SIN_HALLAZGOS = { cuerpo: { datos: [], pagina: 1, tamanoPagina: 20, total: 0 } };

const item = (extra: Partial<ItemBandeja>): ItemBandeja => ({
  id: 'verificacion_posterior:1',
  tipo: 'verificacion_posterior',
  referencia: 'INF2027-1-01',
  descripcion: 'Respaldos',
  fecha: '2027-03-01',
  tono: 'vencido',
  enlace: '/informes/x',
  ...extra,
});

describe('resumen personal de la bandeja (B1, B2, B4 y B5)', () => {
  it('el auditor ve cuántos pendientes son urgentes y sus hallazgos por estado', async () => {
    const resumen: ResumenPersonal = {
      hoy: '2027-03-10',
      auditor: {
        total: 3,
        porEstado: [
          { estado: 'en_curso', cantidad: 2, masAntiguoDias: 37 },
          { estado: 'plan_por_aprobar_auditor', cantidad: 1, masAntiguoDias: 2 },
        ],
      },
      area: null,
    };
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditor')),
      [BANDEJA]: {
        cuerpo: { datos: [item({}), item({ id: 'x:2', tono: 'por_vencer' })], total: 2 },
      },
      [RESUMEN]: { cuerpo: { datos: resumen } },
      [LISTA_DE_HALLAZGOS]: SIN_HALLAZGOS,
    });
    renderizarAplicacion('/hallazgos');
    expect(await screen.findByText('Para empezar: 1 vencidos y 1 por vencer.')).toBeInTheDocument();
    const tarjeta = await screen.findByRole('region', { name: 'Mis hallazgos' });
    expect(within(tarjeta).getByText('el más antiguo, 37 días en ese estado')).toBeInTheDocument();
  });

  it('el área auditada ve sus compromisos con los días y quién decide la siguiente reprogramación, y su cumplimiento', async () => {
    const resumen: ResumenPersonal = {
      hoy: '2027-03-10',
      auditor: null,
      area: {
        compromisos: [
          {
            id: 'h1',
            codigo: 'INF2027-1-01',
            titulo: 'Conciliaciones',
            fechaCompromiso: '2027-03-01',
            diasRestantes: -9,
            reprogramaciones: 1,
            siguienteAprueba: 'jefatura',
          },
          {
            id: 'h2',
            codigo: 'INF2027-1-02',
            titulo: 'Respaldos',
            fechaCompromiso: '2027-04-10',
            diasRestantes: 31,
            reprogramaciones: 0,
            siguienteAprueba: 'auditor',
          },
        ],
        cumplimiento: { cumplen: 1, exigibles: 3, porcentaje: 33 },
      },
    };
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('auditado')),
      [BANDEJA]: { cuerpo: { datos: [], total: 0 } },
      [RESUMEN]: { cuerpo: { datos: resumen } },
      [LISTA_DE_HALLAZGOS]: SIN_HALLAZGOS,
    });
    renderizarAplicacion('/mis-hallazgos');
    expect(await screen.findByText('Venció hace 9 días')).toBeInTheDocument();
    expect(screen.getByText('Faltan 31 días')).toBeInTheDocument();
    expect(
      screen.getByText('1 aprobadas · la siguiente la decide la Jefatura de Auditoría'),
    ).toBeInTheDocument();
    const cumplimiento = screen.getByRole('region', { name: 'Mi cumplimiento' });
    expect(within(cumplimiento).getByText('33 %')).toBeInTheDocument();
  });

  it('la Gerencia no tiene resumen personal', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      [BANDEJA]: { cuerpo: { datos: [], total: 0 } },
      [RESUMEN]: { cuerpo: { datos: { hoy: '2027-03-10', auditor: null, area: null } } },
      [LISTA_DE_HALLAZGOS]: SIN_HALLAZGOS,
    });
    renderizarAplicacion('/hallazgos');
    expect(await screen.findByRole('heading', { level: 1, name: 'Hallazgos' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Mis hallazgos' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Mis compromisos' })).toBeNull();
  });
});
