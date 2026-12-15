import type { PrevisualizacionTraspaso, RespuestaCargo, RespuestaUsuario } from '@sigaud/shared';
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
  usaParaHallazgos: true,
  origen: 'local',
  version: 1,
  titular: {
    id: 't1',
    nombre: 'Luis Andrade',
    correo: 'luis@ejemplo.test',
    desde: '2026-01-01',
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
  auditorAdicional: false,
  sinContrasena: false,
  ultimoIngresoEn: null,
  areas: [],
  atributosDirectorio: null,
  sincronizadoEn: null,
  editable: true,
  version: 1,
  ...extra,
});

const USUARIOS = 'GET /api/v1/administracion/usuarios';
const SUGERIDAS = 'GET /api/v1/administracion/cargos/areas-sugeridas';

describe('catálogo de áreas y titular desde las cuentas (ADR-069)', () => {
  it('si el área ya existe (la trajo el directorio), al guardar se le asigna el jefe y no se duplica', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: { datos: [cargo({ id: 'c9', area: 'Jefatura Administrativa', titular: null })] },
      },
      [USUARIOS]: {
        cuerpo: {
          datos: [
            cuenta({
              id: 'u4',
              nombreCompleto: 'Abel Pacari',
              nombreUsuario: 'apacari',
              correo: 'abel@ejemplo.test',
              atributosDirectorio: {
                cargo: 'Jefe Administrativo',
                departamento: 'Jefatura Administrativa',
              },
            }),
          ],
        },
      },
      'PATCH /api/v1/administracion/cargos/c9': { estado: 204 },
      'POST /api/v1/administracion/cargos/c9/cambio-titular': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialogo).getByLabelText('Nombre del área'),
      'Jefatura Administrativa',
    );
    await userEvent.selectOptions(
      within(dialogo).getByLabelText('Responsable del área'),
      'Abel Pacari (apacari)',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo actualizado.');
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/administracion/cargos')).toBe(false);
    expect(llamadas.some((l) => l.clave === 'PATCH /api/v1/administracion/cargos/c9')).toBe(true);
    expect(
      llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos/c9/cambio-titular')
        ?.cuerpo,
    ).toMatchObject({ usuarioId: 'u4' });
  });

  it('el responsable del área se elige entre las personas de su departamento, si hay varias', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: { datos: [cargo({ id: 'c7', area: 'Asesores de crédito', titular: null })] },
      },
      [USUARIOS]: {
        cuerpo: {
          datos: [
            cuenta({
              id: 'u5',
              nombreCompleto: 'Ana Crédito',
              nombreUsuario: 'acredito',
              atributosDirectorio: { cargo: 'Asesora', departamento: 'Asesores de crédito' },
            }),
            cuenta({
              id: 'u6',
              nombreCompleto: 'Beto Crédito',
              nombreUsuario: 'bcredito',
              atributosDirectorio: { cargo: 'Asesor', departamento: 'Asesores de crédito' },
            }),
            cuenta({
              id: 'u7',
              nombreCompleto: 'Carla Otra',
              nombreUsuario: 'cotra',
              atributosDirectorio: { cargo: 'Contadora', departamento: 'Contabilidad' },
            }),
          ],
        },
      },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cambiar el responsable de Asesores de crédito' }),
    );
    const dialogo = await screen.findByRole('dialog');
    const persona = within(dialogo).getByLabelText('Nuevo responsable');
    expect(
      await within(dialogo).findByRole('option', { name: 'Ana Crédito (acredito)' }),
    ).toBeInTheDocument();
    expect(
      within(dialogo).getByRole('option', { name: 'Beto Crédito (bcredito)' }),
    ).toBeInTheDocument();
    expect(
      within(dialogo).queryByRole('option', { name: 'Carla Otra (cotra)' }),
    ).not.toBeInTheDocument();
    expect(persona).toBeInTheDocument();
  });

  it('al elegir al responsable no se llenan datos: el área, el puesto y el correo se escriben a mano', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [] } },
      [USUARIOS]: {
        cuerpo: {
          datos: [
            cuenta({
              id: 'u3',
              nombreCompleto: 'Pablo Mora',
              nombreUsuario: 'pmora',
              correo: 'pmora@ejemplo.test',
              atributosDirectorio: {
                cargo: 'Asesor de crédito',
                departamento: 'Asesores de crédito',
              },
            }),
          ],
        },
      },
      'POST /api/v1/administracion/cargos': { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre del área'), 'Asesores de crédito');
    await userEvent.selectOptions(
      within(dialogo).getByLabelText('Responsable del área'),
      'Pablo Mora (pmora)',
    );
    expect(within(dialogo).getByLabelText('Nombre del área')).toHaveValue('Asesores de crédito');
    expect(within(dialogo).getByLabelText('Correo del área')).toHaveValue('');
    expect(within(dialogo).getByLabelText('Denominación del puesto')).toHaveValue('');
    await userEvent.type(
      within(dialogo).getByLabelText('Denominación del puesto'),
      'Asesor de crédito',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo creado.');
    const envio = llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos');
    expect(envio?.cuerpo).toMatchObject({
      area: 'Asesores de crédito',
      denominacion: 'Asesor de crédito',
      titular: { usuarioId: 'u3' },
    });
    expect(envio?.cuerpo).not.toHaveProperty('aliasCorreo');
  });

  it('un área nueva (que no está en el AD) se escribe a mano: nombre, puesto y correo', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
      'POST /api/v1/administracion/cargos': { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    const area = within(dialogo).getByLabelText('Nombre del área');
    expect(area).not.toHaveAttribute('readonly');
    await userEvent.type(area, 'Gerencia de Riesgos');
    await userEvent.type(
      within(dialogo).getByLabelText('Denominación del puesto'),
      'Gerente de Riesgos',
    );
    await userEvent.type(within(dialogo).getByLabelText('Correo del área'), 'riesgos@ejemplo.test');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo creado.');
    const envio = llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos');
    expect(envio?.cuerpo).toMatchObject({
      area: 'Gerencia de Riesgos',
      denominacion: 'Gerente de Riesgos',
      aliasCorreo: 'riesgos@ejemplo.test',
    });
  });

  it('un área nueva exige su nombre antes de guardar', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialogo).findByText('Escriba el nombre del área.')).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/administracion/cargos')).toBe(false);
  });

  it('un área que viene del AD no se reescribe al editarla', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: { datos: [cargo({ id: 'c3', area: 'Contabilidad', origen: 'directorio' })] },
      },
      [USUARIOS]: { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Contabilidad' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByLabelText('Nombre del área')).toHaveAttribute('readonly');
    expect(within(dialogo).getByLabelText('Correo del área')).toHaveAttribute('readonly');
  });

  it('el listado se filtra por origen y por responsable, y muestra el resumen', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [
            cargo({ id: 'c1', area: 'Tesorería', origen: 'local' }),
            cargo({ id: 'c2', area: 'Contabilidad', origen: 'directorio', titular: null }),
          ],
        },
      },
      [USUARIOS]: { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/administracion/cargos');
    expect(await screen.findByRole('button', { name: /Todas 2/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Del AD 1/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sin responsable 1/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Del AD/ }));
    expect(screen.getByText('Contabilidad')).toBeInTheDocument();
    expect(screen.queryByText('Tesorería')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Todas/ }));
    await userEvent.click(screen.getByRole('button', { name: /Sin responsable/ }));
    expect(screen.getByText('Contabilidad')).toBeInTheDocument();
    expect(screen.queryByText('Tesorería')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sin responsable/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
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
      await screen.findByRole('button', { name: 'Cambiar el responsable de Tesorería' }),
    );
    const dialogo = await screen.findByRole('dialog');
    const persona = within(dialogo).getByLabelText('Nuevo responsable');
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
    expect(
      within(dialogo).queryByLabelText('Nombre del nuevo responsable'),
    ).not.toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Revisar el aviso' }));
    await userEvent.click(
      await within(dialogo).findByRole('button', { name: 'Confirmar el cambio' }),
    );
    await screen.findByText(/Responsable cambiado/);
    const envio = llamadas.find(
      (l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular',
    );
    // Solo viaja la cuenta: el nombre y el correo los pone el servidor, desde la cuenta.
    expect(envio?.cuerpo).toMatchObject({ usuarioId: 'u1' });
    expect(Object.keys(envio?.cuerpo ?? {}).sort()).toEqual(['desde', 'usuarioId']);
  });

  it('al editar un área sin responsable, el que se elige queda como responsable', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo({ titular: null })] } },
      [SUGERIDAS]: { cuerpo: { datos: [] } },
      [USUARIOS]: {
        cuerpo: {
          datos: [
            cuenta({
              id: 'u9',
              nombreCompleto: 'Héctor Benítez',
              nombreUsuario: 'hbenitez',
              correo: 'hector@ejemplo.test',
              atributosDirectorio: { cargo: 'Jefe de Tesorería', departamento: 'Tesorería' },
            }),
          ],
        },
      },
      'PATCH /api/v1/administracion/cargos/c1': { estado: 204 },
      'POST /api/v1/administracion/cargos/c1/cambio-titular': { estado: 204 },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.selectOptions(
      within(dialogo).getByLabelText('Responsable del área'),
      'Héctor Benítez (hbenitez)',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo actualizado.');
    expect(
      llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular')
        ?.cuerpo,
    ).toMatchObject({ usuarioId: 'u9' });
    expect(
      llamadas.find((l) => l.clave === 'PATCH /api/v1/administracion/cargos/c1')?.cuerpo,
    ).not.toHaveProperty('jefeUsuarioId');
  });

  it('un área con responsable no permite elegir otro al editar: se cambia con el botón Cambiar el responsable', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    const responsable = within(dialogo).getByLabelText('Responsable del área');
    expect(responsable.tagName).toBe('INPUT');
    expect(responsable).toHaveValue('Luis Andrade');
    expect(responsable).toHaveAttribute('readonly');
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
      await screen.findByRole('button', { name: 'Cambiar el responsable de Tesorería' }),
    );
    const dialogo = await screen.findByRole('dialog');
    // La persona se elige de las cuentas: nada se escribe a mano.
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Nuevo responsable'),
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
    await screen.findByText(/Responsable cambiado/);
    const envio = llamadas.find(
      (l) => l.clave === 'POST /api/v1/administracion/cargos/c1/cambio-titular',
    );
    expect(envio?.cuerpo).toMatchObject({ usuarioId: 'u1' });
    expect(Object.keys(envio?.cuerpo ?? {}).sort()).toEqual(['desde', 'usuarioId']);
  });

  it('el icono de eliminar solo aparece en áreas locales', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: {
          datos: [
            cargo({ id: 'c1', area: 'Tesorería', titular: null, origen: 'local' }),
            cargo({ id: 'c2', area: 'Contabilidad', titular: null, origen: 'directorio' }),
          ],
        },
      },
    });
    renderizarAplicacion('/administracion/cargos');
    expect(await screen.findByRole('button', { name: 'Eliminar Tesorería' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar Contabilidad' })).not.toBeInTheDocument();
  });

  it('un área con hallazgos no se elimina: la ventana dice por qué', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
    });
    renderizarAplicacion('/administracion/cargos');
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText('No se puede eliminar Tesorería')).toBeInTheDocument();
    expect(within(dialogo).queryByText(/Un responsable asignado/)).not.toBeInTheDocument();
    expect(within(dialogo).getByText('3 hallazgos registrados')).toBeInTheDocument();
    expect(
      within(dialogo).queryByRole('button', { name: 'Eliminar el cargo' }),
    ).not.toBeInTheDocument();
  });

  it('un área sin hallazgos se elimina con motivo; si la API la rechaza, se muestra el motivo', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: { datos: [cargo({ titular: null, hallazgosTotales: 0, hallazgosAbiertos: 0 })] },
      },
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
