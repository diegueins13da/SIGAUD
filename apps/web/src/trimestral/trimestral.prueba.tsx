import type {
  InstantaneaTrimestral,
  RespuestaRevisionAcceso,
  RespuestaRevisionPendiente,
  RespuestaTrimestral,
  ResumenTrimestral,
} from '@sigaud/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  instalarServidorFalso,
  reiniciarEntorno,
  renderizarAplicacion,
  respuestaSesion,
  sesionDe,
} from '../soporte-pruebas/entorno';
import { periodosGenerables } from './periodos';

afterEach(reiniciarEntorno);

const SESION = 'GET /api/v1/autenticacion/sesion';

const instantanea: InstantaneaTrimestral = {
  periodo: '2026-Q3',
  desde: '2026-07-01',
  hasta: '2026-09-30',
  generadoEn: '2026-10-01T11:00:00.000Z',
  organizacion: 'COAC Horizonte Andino Ltda.',
  organoAprobador: 'Consejo de Vigilancia',
  plan: {
    anio: 2026,
    estado: 'aprobado',
    numeroActa: 'CV-061-2025',
    planificadas: 20,
    ejecutadas: 11,
    porcentaje: 0.55,
    meta: 0.9,
    semaforo: 'rojo',
    solicitudesPendientes: 2,
    obligatoriasSinTrabajo: 0,
    cambios: [
      {
        fecha: '2026-08-12',
        accion: 'actividad.creada',
        objeto: 'Actividad A4',
        motivo: 'Solicitud de la Gerencia',
      },
    ],
  },
  indicadoresDelPlan: [
    {
      clave: 'cumplimiento',
      nombre: 'Cumplimiento del PAAR',
      operador: '>=',
      meta: 0.9,
      valor: 0.55,
      cumple: false,
      detalle: '11 de 20',
    },
  ],
  tablero: [{ clave: 'vencidos', valor: 7, anterior: 4 }],
  vencidos: {
    abiertos: 30,
    total: 7,
    alOrgano: 2,
    riesgoAlto: 3,
    filas: [
      {
        codigo: 'H-0042',
        informe: 'INF2026-3',
        titulo: 'Conciliaciones sin revisar',
        area: 'Contabilidad',
        riesgo: 'alto',
        diasVencido: 120,
        reprogramaciones: 3,
      },
    ],
  },
  reprogramacionesTercerNivel: [],
  riesgosAsumidos: [
    {
      codigo: 'H-0050',
      informe: 'INF2026-4',
      titulo: 'Contratos sin respaldo',
      area: 'Adquisiciones',
      riesgo: 'medio',
      estado: 'aprobado',
      aprobadoEn: '2026-09-10',
      conocidoEn: null,
      actaOrgano: null,
    },
  ],
  descargosAceptados: [],
  conclusiones: ['Hay 7 hallazgos vencidos y 2 superan los 90 días.'],
  recomendaciones: ['Escalar H-0042 al órgano aprobador.'],
};

const informe = (extra: Partial<RespuestaTrimestral> = {}): RespuestaTrimestral => ({
  periodo: '2026-Q3',
  estado: 'borrador',
  desde: '2026-07-01',
  hasta: '2026-09-30',
  enviadoEn: null,
  conocidoEn: null,
  actaOrgano: null,
  enviadoPor: null,
  instantanea,
  ...extra,
});

describe('periodos', () => {
  it('ofrece los trimestres ya cerrados que todavía no tienen informe', () => {
    expect(periodosGenerables(new Date(2026, 10, 23), ['2026-Q3'])).toEqual([
      '2026-Q2',
      '2026-Q1',
      '2025-Q4',
      '2025-Q3',
      '2025-Q2',
    ]);
  });
});

describe('informe trimestral (RF-82)', () => {
  it('la lista muestra cada informe con su estado y la Jefatura puede generar uno', async () => {
    const lista: ResumenTrimestral[] = [
      {
        periodo: '2026-Q3',
        estado: 'borrador',
        desde: '2026-07-01',
        hasta: '2026-09-30',
        enviadoEn: null,
        conocidoEn: null,
        actaOrgano: null,
      },
      {
        periodo: '2026-Q2',
        estado: 'conocido',
        desde: '2026-04-01',
        hasta: '2026-06-30',
        enviadoEn: '2026-07-03T10:00:00Z',
        conocidoEn: '2026-07-20T10:00:00Z',
        actaOrgano: 'CV-070-2026',
      },
    ];
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      'GET /api/v1/trimestral': { cuerpo: { datos: lista } },
    });
    renderizarAplicacion('/trimestral');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Informe trimestral' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('3.er trimestre de 2026')).toBeInTheDocument();
    expect(screen.getByText('Espera la revisión de la Jefatura')).toBeInTheDocument();
    expect(screen.getByText('Conocido en el acta CV-070-2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generar un informe' })).toBeInTheDocument();
  });

  it('quien solo lee no ve el botón de generar', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('gerencia')),
      'GET /api/v1/trimestral': { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/trimestral');
    expect(await screen.findByText('Todavía no hay informes trimestrales')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generar un informe' })).not.toBeInTheDocument();
  });

  it('la Jefatura revisa el borrador, ve las cifras congeladas y lo envía al órgano', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      'GET /api/v1/trimestral/2026-Q3': { cuerpo: { datos: informe() } },
      'POST /api/v1/trimestral/2026-Q3/enviar': { estado: 204 },
    });
    renderizarAplicacion('/trimestral/2026-Q3');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Informe trimestral · 3\.er trimestre de 2026/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Conciliaciones sin revisar')).toBeInTheDocument();
    expect(
      screen.getByText('Hay 7 hallazgos vencidos y 2 superan los 90 días.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/11 de 20 trabajos ejecutados \(55 %\)/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Descargar PDF/ })).toHaveAttribute(
      'href',
      '/api/v1/trimestral/2026-Q3/pdf',
    );
    expect(screen.queryByRole('button', { name: 'Registrar el acta' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar al órgano aprobador' }));
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Enviar al órgano aprobador' }),
    );
    expect(await screen.findByText('Informe enviado al órgano aprobador.')).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/trimestral/2026-Q3/enviar')).toBe(true);
  });

  it('el órgano aprobador registra el acta y no puede enviar ni recalcular', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('organo_aprobador')),
      'GET /api/v1/trimestral/2026-Q3': {
        cuerpo: { datos: informe({ estado: 'enviado', enviadoPor: 'Paola Vega' }) },
      },
      'POST /api/v1/trimestral/2026-Q3/tomar-conocimiento': { estado: 204 },
    });
    renderizarAplicacion('/trimestral/2026-Q3');
    await screen.findByRole('button', { name: 'Registrar el acta' });
    expect(
      screen.queryByRole('button', { name: 'Enviar al órgano aprobador' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recalcular las cifras' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Registrar el acta' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registrar' }));
    expect(
      await within(dialogo).findByText('Escriba el número o la referencia del acta.'),
    ).toBeInTheDocument();
    await userEvent.type(within(dialogo).getByLabelText('Acta de la sesión'), 'CV-070-2026');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registrar' }));
    expect(
      await screen.findByText('Acta registrada: el informe quedó conocido.'),
    ).toBeInTheDocument();
    expect(
      llamadas.find((l) => l.clave === 'POST /api/v1/trimestral/2026-Q3/tomar-conocimiento')
        ?.cuerpo,
    ).toEqual({
      acta: 'CV-070-2026',
    });
  });
});

describe('revisión de accesos (RF-101)', () => {
  const personas = [
    {
      id: 'u1',
      nombreUsuario: 'pvega',
      nombreCompleto: 'Paola Vega',
      rol: 'jefatura_auditoria',
      nombreRol: 'Jefatura de Auditoría',
      origen: 'local',
      dobleFactor: true,
      ultimoIngresoEn: '2026-11-20T10:00:00Z',
      inactivo: false,
    },
    {
      id: 'u2',
      nombreUsuario: 'psalazar',
      nombreCompleto: 'Patricio Salazar',
      rol: 'auditado',
      nombreRol: 'Área auditada',
      origen: 'local',
      dobleFactor: false,
      ultimoIngresoEn: null,
      inactivo: true,
    },
  ];
  const pendiente = (
    extra: Partial<RespuestaRevisionPendiente> = {},
  ): RespuestaRevisionPendiente => ({
    periodo: '2026-Q4',
    certificada: false,
    usuarios: personas,
    ...extra,
  });

  it('no tiene decisión por defecto: certifica solo cuando cada cuenta tiene una decisión', async () => {
    const historial: RespuestaRevisionAcceso[] = [];
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      'GET /api/v1/revisiones-acceso/pendiente': { cuerpo: { datos: pendiente() } },
      'GET /api/v1/revisiones-acceso': { cuerpo: { datos: historial } },
      'POST /api/v1/revisiones-acceso': { estado: 201, cuerpo: { datos: { id: 'r1' } } },
    });
    renderizarAplicacion('/revision-accesos');
    expect(await screen.findByText('Patricio Salazar')).toBeInTheDocument();
    expect(screen.getByText('Sin ingresar hace tiempo')).toBeInTheDocument();
    const grupo = screen.getByRole('radiogroup', { name: 'Decisión sobre Patricio Salazar' });
    expect(within(grupo).getByRole('radio', { name: 'Mantener' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    // Sin decidir todas las cuentas, no se puede certificar.
    expect(screen.getByRole('button', { name: 'Certificar la revisión' })).toBeDisabled();
    expect(screen.getByText(/Falta decidir 2 cuenta\(s\)/)).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Decisión sobre Paola Vega' })).getByRole(
        'radio',
        { name: 'Mantener' },
      ),
    );
    // Falta una cuenta: todavía no se puede certificar.
    expect(screen.getByRole('button', { name: 'Certificar la revisión' })).toBeDisabled();
    expect(screen.getByText(/Falta decidir 1 cuenta/)).toBeInTheDocument();
    await userEvent.click(within(grupo).getByRole('radio', { name: 'Revocar' }));
    expect(within(grupo).getByRole('radio', { name: 'Revocar' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Certificar la revisión' }));
    const dialogo = await screen.findByRole('alertdialog');
    expect(within(dialogo).getByText(/se revocan 1: Patricio Salazar/)).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Certificar la revisión' }));
    expect(
      await screen.findByText(/Revisión del 4\.º trimestre de 2026 certificada/),
    ).toBeInTheDocument();
    expect(llamadas.find((l) => l.clave === 'POST /api/v1/revisiones-acceso')?.cuerpo).toEqual({
      detalles: [
        { usuarioId: 'u1', decision: 'mantener' },
        { usuarioId: 'u2', decision: 'revocar' },
      ],
    });
  });

  it('una revisión ya certificada no se puede cambiar y muestra el historial', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      'GET /api/v1/revisiones-acceso/pendiente': {
        cuerpo: { datos: pendiente({ certificada: true }) },
      },
      'GET /api/v1/revisiones-acceso': {
        cuerpo: {
          datos: [
            {
              id: 'r1',
              periodo: '2026-Q4',
              certificadoPor: 'Paola Vega',
              certificadoEn: '2026-11-22T10:00:00Z',
              mantenidos: 9,
              revocados: 1,
              revocadas: [{ nombreUsuario: 'x', nombreCompleto: 'Persona Equis' }],
            },
          ],
        },
      },
    });
    renderizarAplicacion('/revision-accesos');
    expect(await screen.findByText(/ya se certificó/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Certificar la revisión' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('radio', { name: 'Revocar' })[0]).toBeDisabled();
    expect(await screen.findByText('Persona Equis')).toBeInTheDocument();
  });

  it('el Administrador no la certifica: no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('administrador')) });
    renderizarAplicacion('/revision-accesos');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
  });
});
