import type { RespuestaConfiguracionRespaldos, ResumenRespaldo } from '@sigaud/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
const BASE = '/api/v1/administracion';

const configuracion = (
  extra: Partial<RespuestaConfiguracionRespaldos> = {},
): RespuestaConfiguracionRespaldos => ({
  activo: true,
  hora: '01:00',
  conservarDiarios: 30,
  conservarMensuales: 12,
  carpeta: null,
  carpetaEfectiva: '/datos/respaldos',
  cifrar: false,
  tieneFrase: false,
  herramientasDisponibles: true,
  versionHerramienta: 'pg_dump (PostgreSQL) 17.2',
  ...extra,
});

const respaldo: ResumenRespaldo = {
  id: 'r1',
  iniciadoEn: '2027-03-10T06:00:00.000Z',
  terminadoEn: '2027-03-10T06:01:00.000Z',
  origen: 'automatico',
  estado: 'correcto',
  archivo: 'sigaud-20270310T060000Z.dump',
  tamanoBytes: 5 * 1024 * 1024,
  sha256: 'a'.repeat(64),
  cifrado: false,
  incluyeConfiguracion: false,
  error: null,
  eliminado: false,
  solicitadoPor: null,
};

describe('respaldos', () => {
  it('muestra la configuración, avisa que no están cifrados y lista el historial', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/configuracion/respaldos`]: { cuerpo: { datos: configuracion() } },
      [`GET ${BASE}/respaldos`]: { cuerpo: { datos: [respaldo] } },
    });
    renderizarAplicacion('/administracion/respaldos');
    expect(await screen.findByText(/no están cifrados/)).toBeInTheDocument();
    expect(await screen.findByText('Correcto')).toBeInTheDocument();
    expect(screen.getByText('5.0 MB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verificar' })).toBeInTheDocument();
  });

  it('sin pg_dump explica qué hacer y no deja respaldar', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/configuracion/respaldos`]: {
        cuerpo: {
          datos: configuracion({ herramientasDisponibles: false, versionHerramienta: null }),
        },
      },
      [`GET ${BASE}/respaldos`]: { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/administracion/respaldos');
    expect(await screen.findByText(/No se encontró pg_dump/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hacer un respaldo ahora' })).toBeDisabled();
    expect(await screen.findByText('Todavía no hay respaldos.')).toBeInTheDocument();
  });

  it('verifica un respaldo y muestra el resultado', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/configuracion/respaldos`]: { cuerpo: { datos: configuracion() } },
      [`GET ${BASE}/respaldos`]: { cuerpo: { datos: [respaldo] } },
      [`POST ${BASE}/respaldos/r1/verificar`]: {
        cuerpo: {
          datos: { huellaCorrecta: true, contenidoLegible: true, detalle: 'La huella coincide.' },
        },
      },
    });
    renderizarAplicacion('/administracion/respaldos');
    await userEvent.click(await screen.findByRole('button', { name: 'Verificar' }));
    expect(await screen.findByText('La huella coincide.')).toBeInTheDocument();
  });
});
