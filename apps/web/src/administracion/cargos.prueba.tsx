import type {
  DatosDelTraspaso,
  PrevisualizacionTraspaso,
  RespuestaAreaSugerida,
  RespuestaCargo,
  RespuestaUsuario,
} from '@sigaud/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
const LISTA = 'GET /api/v1/administracion/cargos';

const cargo = (extra: Partial<RespuestaCargo> = {}): RespuestaCargo => ({
  id: 'c1',
  area: 'Tesorería',
  denominacion: 'Jefatura',
  aliasCorreo: null,
  nombreJefe: null,
  correoJefe: null,
  version: 1,
  titular: {
    id: 't1',
    nombre: 'Luis Andrade',
    correo: 'luis@ejemplo.test',
    desde: '2026-01-01',
    confirmado: true,
    venceTraspasoEn: null,
  },
  suplencias: [],
  hallazgosAbiertos: 2,
  hallazgosTotales: 3,
  ...extra,
});

const cuenta = (extra: Partial<RespuestaUsuario> = {}): RespuestaUsuario => ({
  id: 'u1',
  nombreUsuario: 'mparedes',
  nombreCompleto: 'Marta Paredes',
  correo: 'marta@ejemplo.test',
  origenAutenticacion: 'local',
  rol: { clave: 'auditado', nombre: 'Área auditada', claveBase: 'auditado' },
  activo: true,
  bloqueado: false,
  dobleFactorInscrito: false,
  requiereDobleFactor: false,
  sinContrasena: false,
  ultimoIngresoEn: null,
  areas: [],
  version: 1,
  ...extra,
});

const USUARIOS = 'GET /api/v1/administracion/usuarios';
const SUGERIDAS = 'GET /api/v1/administracion/cargos/areas-sugeridas';

const sugerida = (extra: Partial<RespuestaAreaSugerida>): RespuestaAreaSugerida => ({
  id: 'a1',
  nombre: 'Tesorería',
  denominacion: 'Tesorero',
  descripcion: 'Efectivo, bancos, liquidez y pagos.',
  existe: false,
  ...extra,
});

describe('catálogo de áreas y titular desde las cuentas (ADR-069)', () => {
  it('ofrece las áreas habituales que aún no tienen cargo y rellena el puesto al elegir una', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
      [SUGERIDAS]: {
        cuerpo: {
          datos: [
            sugerida({}),
            sugerida({
              id: 'a2',
              nombre: 'Contabilidad',
              denominacion: 'Contador General',
              existe: true,
            }),
          ],
        },
      },
      'POST /api/v1/administracion/cargos': { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    const area = within(dialogo).getByLabelText('Área');
    // Solo se ofrece la que todavía no tiene cargo, más la opción de escribir otra.
    expect(
      within(dialogo).getByRole('option', { name: 'Tesorería · Tesorero' }),
    ).toBeInTheDocument();
    expect(within(dialogo).queryByRole('option', { name: /Contabilidad/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(area, 'Tesorería · Tesorero');
    expect(within(dialogo).getByText('Efectivo, bancos, liquidez y pagos.')).toBeInTheDocument();
    expect(within(dialogo).getByLabelText('Denominación del puesto')).toHaveValue('Tesorero');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo creado.');
    const envio = llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos');
    expect(envio?.cuerpo).toMatchObject({ area: 'Tesorería', denominacion: 'Tesorero' });
  });

  it('permite escribir un área propia con «Otra área»', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
      [SUGERIDAS]: { cuerpo: { datos: [sugerida({})] } },
      'POST /api/v1/administracion/cargos': { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).queryByLabelText('Nombre del área')).not.toBeInTheDocument();
    await userEvent.selectOptions(
      within(dialogo).getByLabelText('Área'),
      'Otra área (escribir el nombre)',
    );
    await userEvent.type(within(dialogo).getByLabelText('Nombre del área'), 'Fideicomisos');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo creado.');
    const envio = llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos');
    expect(envio?.cuerpo).toMatchObject({ area: 'Fideicomisos' });
  });

  it('el titular se elige de las cuentas de Auditado y se envía vinculado a su cuenta', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      [SUGERIDAS]: { cuerpo: { datos: [] } },
      [USUARIOS]: {
        cuerpo: {
          datos: [
            cuenta(),
            // No se ofrecen: una cuenta de auditor, una desactivada y una sin correo.
            cuenta({
              id: 'u2',
              nombreCompleto: 'Rosa Auditora',
              nombreUsuario: 'rparedes',
              rol: { clave: 'auditor', nombre: 'Auditor', claveBase: 'auditor' },
            }),
            cuenta({
              id: 'u3',
              nombreCompleto: 'Pedro Baja',
              nombreUsuario: 'pbaja',
              activo: false,
            }),
            cuenta({
              id: 'u4',
              nombreCompleto: 'Sin Correo',
              nombreUsuario: 'scorreo',
              correo: null,
            }),
          ],
        },
      },
      'POST /api/v1/administracion/cargos/c1/cambio-titular/previsualizar': {
        cuerpo: {
          datos: {
            asunto: 'x',
            destinatarios: ['marta@ejemplo.test'],
            conCopia: [],
            hallazgos: [],
          },
        },
      },
      'POST /api/v1/administracion/cargos/c1/cambio-titular': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el titular de Tesorería' }),
    );
    const dialogo = await screen.findByRole('dialog');
    const persona = within(dialogo).getByLabelText('Nuevo titular');
    expect(
      await within(dialogo).findByRole('option', { name: 'Marta Paredes (mparedes)' }),
    ).toBeInTheDocument();
    // Solo se ofrece la cuenta válida (más «Elija…»): ni la de auditor, ni la desactivada, ni la sin correo.
    expect(
      within(persona)
        .getAllByRole('option')
        .map((opcion) => opcion.textContent),
    ).toEqual(['Elija una persona…', 'Marta Paredes (mparedes)']);
    await userEvent.selectOptions(persona, 'Marta Paredes (mparedes)');
    // Con una cuenta no se escribe nada a mano.
    expect(within(dialogo).queryByLabelText('Nombre del nuevo titular')).not.toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Revisar el aviso' }));
    await userEvent.click(
      await within(dialogo).findByRole('button', { name: 'Confirmar el cambio' }),
    );
    await screen.findByText(/Titular cambiado/);
    const envio = llamadas.find(
      (l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular',
    );
    // Solo viaja la cuenta: el nombre y el correo los pone el servidor, desde la cuenta.
    expect(envio?.cuerpo).toMatchObject({ usuarioId: 'u1' });
    expect(Object.keys(envio?.cuerpo ?? {}).sort()).toEqual(['desde', 'usuarioId']);
  });

  it('el jefe del área también se elige de las cuentas, de cualquier rol, y se puede dejar sin jefe', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [cargo({ nombreJefe: 'Héctor Benítez', correoJefe: 'hector@ejemplo.test' })],
        },
      },
      [SUGERIDAS]: { cuerpo: { datos: [] } },
      [USUARIOS]: {
        cuerpo: {
          datos: [
            cuenta(),
            cuenta({
              id: 'u9',
              nombreCompleto: 'Héctor Benítez',
              nombreUsuario: 'gerencia',
              correo: 'hector@ejemplo.test',
              rol: { clave: 'gerencia', nombre: 'Gerencia General', claveBase: 'gerencia' },
            }),
            cuenta({
              id: 'u3',
              nombreCompleto: 'Pedro Baja',
              nombreUsuario: 'pbaja',
              activo: false,
            }),
          ],
        },
      },
      'PATCH /api/v1/administracion/cargos/c1': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    // No se pide escribir el nombre ni el correo del jefe.
    expect(within(dialogo).queryByLabelText('Correo del jefe')).not.toBeInTheDocument();
    const jefe = within(dialogo).getByLabelText('Jefe del área');
    // El jefe actual se reconoce por su correo y se ofrecen cuentas de cualquier rol, no las desactivadas.
    await within(dialogo).findByRole('option', { name: 'Héctor Benítez (gerencia)' });
    expect(jefe).toHaveValue('u9');
    expect(
      within(jefe)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Sin jefe indicado', 'Marta Paredes (mparedes)', 'Héctor Benítez (gerencia)']);
    await userEvent.selectOptions(jefe, 'Sin jefe indicado');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo actualizado.');
    expect(
      llamadas.find((l) => l.clave === 'PATCH /api/v1/administracion/cargos/c1')?.cuerpo,
    ).toMatchObject({ jefeUsuarioId: null });
  });

  it('al editar sin tocar el jefe no se envía nada de él: un jefe escrito a mano en datos antiguos se conserva', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [cargo({ nombreJefe: 'Jefe Antiguo', correoJefe: 'antiguo@ejemplo.test' })],
        },
      },
      [SUGERIDAS]: { cuerpo: { datos: [] } },
      [USUARIOS]: { cuerpo: { datos: [cuenta()] } },
      'PATCH /api/v1/administracion/cargos/c1': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo actualizado.');
    const cuerpo = llamadas.find(
      (l) => l.clave === 'PATCH /api/v1/administracion/cargos/c1',
    )?.cuerpo;
    expect(cuerpo).not.toHaveProperty('jefeUsuarioId');
  });
});

describe('cargos, titulares y suplencias (RF-60 a RF-63)', () => {
  it('lista los cargos con su titular, su suplente y lo que falta confirmar', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [
            cargo(),
            cargo({
              id: 'c2',
              area: 'Cartera',
              titular: {
                id: 't2',
                nombre: 'Marta Paredes',
                correo: 'marta@ejemplo.test',
                desde: '2027-03-10',
                confirmado: false,
                venceTraspasoEn: '2027-03-25T00:00:00.000Z',
              },
              suplencias: [
                {
                  id: 's1',
                  nombre: 'Ana Zambrano',
                  correo: 'ana@ejemplo.test',
                  desde: '2027-03-01',
                  hasta: '2027-03-31',
                  estado: 'vigente',
                },
              ],
            }),
          ],
        },
      },
    });
    renderizarAplicacion('/administracion/cargos');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Personas y áreas' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Tesorería')).toBeInTheDocument();
    expect(screen.getByText('Luis Andrade')).toBeInTheDocument();
    expect(screen.getByText('Falta confirmar')).toBeInTheDocument();
    expect(screen.getByText(/Ana Zambrano \(hasta el/)).toBeInTheDocument();
  });

  it('el cambio de titular se revisa antes de enviarse y entonces se confirma', async () => {
    const previa: PrevisualizacionTraspaso = {
      asunto: 'Traspaso de hallazgos del cargo Tesorería',
      destinatarios: ['marta@ejemplo.test'],
      conCopia: ['jefatura@ejemplo.test'],
      hallazgos: [
        {
          codigo: 'H-001',
          titulo: 'Conciliaciones sin firma',
          estado: 'abierto',
          fechaCompromiso: null,
        },
      ],
    };
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      [USUARIOS]: { cuerpo: { datos: [cuenta()] } },
      'POST /api/v1/administracion/cargos/c1/cambio-titular/previsualizar': {
        cuerpo: { datos: previa },
      },
      'POST /api/v1/administracion/cargos/c1/cambio-titular': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el titular de Tesorería' }),
    );
    const dialogo = await screen.findByRole('dialog');
    // La persona se elige de las cuentas: nada se escribe a mano.
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Nuevo titular'),
      'Marta Paredes (mparedes)',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Revisar el aviso' }));
    expect(await within(dialogo).findByText(/H-001/)).toBeInTheDocument();
    expect(within(dialogo).getByText(/jefatura@ejemplo.test/)).toBeInTheDocument();
    // Nada se envía hasta confirmar.
    expect(
      llamadas.some((l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular'),
    ).toBe(false);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar el cambio' }));
    await screen.findByText(/Titular cambiado/);
    const envio = llamadas.find(
      (l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular',
    );
    expect(envio?.cuerpo).toMatchObject({ usuarioId: 'u1' });
    expect(Object.keys(envio?.cuerpo ?? {}).sort()).toEqual(['desde', 'usuarioId']);
  });

  it('un cargo con hallazgos no se elimina y el motivo es obligatorio', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      'DELETE /api/v1/administracion/cargos/c1': errorApi(422, 'CARGO_CON_HALLAZGOS'),
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar el cargo' }));
    expect(await within(dialogo).findByText('Escriba el motivo.')).toBeInTheDocument();
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Área fusionada');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar el cargo' }));
    expect(
      await within(dialogo).findByText(/tiene hallazgos y no se puede eliminar/),
    ).toBeInTheDocument();
  });

  it('quien no administra el sistema no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/administracion/cargos');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
  });
});

describe('enlace de traspaso (F-09)', () => {
  const datos = (extra: Partial<DatosDelTraspaso> = {}): DatosDelTraspaso => ({
    cargo: 'Tesorería',
    titular: 'Marta Paredes',
    desde: '2027-03-10',
    vence: '2027-03-25T00:00:00.000Z',
    confirmado: false,
    hallazgos: [
      {
        codigo: 'H-001',
        titulo: 'Conciliaciones sin firma',
        estado: 'abierto',
        fechaCompromiso: null,
      },
    ],
    ...extra,
  });

  it('muestra los hallazgos que pasan al cargo y confirma la recepción sin iniciar sesión', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'GET /api/v1/traspaso/abc123': { cuerpo: { datos: datos() } },
      'POST /api/v1/traspaso/abc123/confirmar': { estado: 204 },
    });
    renderizarAplicacion('/traspaso/abc123');
    expect(await screen.findByText(/Conciliaciones sin firma/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmo que recibí el traspaso' }));
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/traspaso/abc123/confirmar')).toBe(true);
  });

  it('un enlace vencido o inventado lo dice con palabras', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'GET /api/v1/traspaso/malo': errorApi(404, 'NO_ENCONTRADO'),
    });
    renderizarAplicacion('/traspaso/malo');
    expect(await screen.findByRole('alert')).toHaveTextContent(/no es válido o ya venció/);
  });
});
