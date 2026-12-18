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

/** Las áreas se administran en la ventana «Áreas» de Personas (ADR-095). */
async function abrirAreas(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Áreas' }));
}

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
  areaPertenencia: null,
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

describe('catálogo de áreas y titular desde las cuentas (ADR-069)', () => {
  it('un área que viene del AD no se reescribe al editarla', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: {
        cuerpo: { datos: [cargo({ id: 'c3', area: 'Contabilidad', origen: 'directorio' })] },
      },
      [USUARIOS]: { cuerpo: { datos: [] } },
    });
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Contabilidad' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByLabelText('Nombre del área')).toHaveAttribute('readonly');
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
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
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

  it('un área nueva es solo su nombre: se envía sin puesto ni correo', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
      'POST /api/v1/administracion/cargos': { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).queryByLabelText('Responsable del área')).not.toBeInTheDocument();
    expect(within(dialogo).queryByLabelText('Correo del área')).not.toBeInTheDocument();
    await userEvent.type(within(dialogo).getByLabelText('Nombre del área'), 'Gerencia de Riesgos');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo creado.');
    const envio = llamadas.find((l) => l.clave === 'POST /api/v1/administracion/cargos');
    expect(envio?.cuerpo).toMatchObject({ area: 'Gerencia de Riesgos', denominacion: '' });
    expect(envio?.cuerpo).not.toHaveProperty('aliasCorreo');
    expect(envio?.cuerpo).not.toHaveProperty('titular');
  });

  it('un nombre que ya existe, sin tildes ni mayúsculas, no se guarda: se avisa antes', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo({ area: 'Tesorería' })] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
      'POST /api/v1/administracion/cargos': { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cargo' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre del área'), 'TESORERIA');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    expect(
      await within(dialogo).findByText('Ya existe un área con ese nombre.'),
    ).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/administracion/cargos')).toBe(false);
  });

  it('editar un área cambia solo su nombre, sin tocar responsable ni correo', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      [USUARIOS]: { cuerpo: { datos: [] } },
      'PATCH /api/v1/administracion/cargos/c1': { estado: 204 },
    });
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).queryByLabelText('Responsable del área')).not.toBeInTheDocument();
    const nombre = within(dialogo).getByLabelText('Nombre del área');
    await userEvent.clear(nombre);
    await userEvent.type(nombre, 'Tesorería general');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Cargo actualizado.');
    const cuerpo = llamadas.find(
      (l) => l.clave === 'PATCH /api/v1/administracion/cargos/c1',
    )?.cuerpo;
    expect(cuerpo).toMatchObject({ area: 'Tesorería general' });
    expect(cuerpo).not.toHaveProperty('denominacion');
    expect(cuerpo).not.toHaveProperty('aliasCorreo');
    expect(cuerpo).not.toHaveProperty('titular');
  });
  it('la Jefatura no entra a Personas y áreas (ADR-101): no asigna responsables ni administra áreas', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
      [USUARIOS]: { cuerpo: { datos: [cuenta()] } },
    });
    renderizarAplicacion('/administracion/personas');
    expect(await screen.findByRole('heading', { name: 'Sin Acceso' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Asignar Área' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva persona' })).not.toBeInTheDocument();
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
    renderizarAplicacion('/administracion/personas');
    expect(await screen.findByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
    await abrirAreas();
    expect(await screen.findByText('Tesorería')).toBeInTheDocument();
    expect(screen.getByText('Luis Andrade')).toBeInTheDocument();
    expect(screen.getByText(/Ana Zambrano \(hasta el/)).toBeInTheDocument();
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
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
    expect(await screen.findByRole('button', { name: 'Eliminar Tesorería' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar Contabilidad' })).not.toBeInTheDocument();
  });

  it('un área con hallazgos no se elimina: la ventana dice por qué', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [LISTA]: { cuerpo: { datos: [cargo()] } },
    });
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar Tesorería' }));
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText('No Se Puede Eliminar Tesorería')).toBeInTheDocument();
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
    renderizarAplicacion('/administracion/personas');
    await abrirAreas();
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

  it('asignar un área desde la fila de la persona: se elige el área y el cambio se revisa con la persona ya fijada', async () => {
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
    renderizarAplicacion('/administracion/personas');
    await userEvent.click(
      within(await screen.findByRole('row', { name: /Marta Paredes/ })).getByRole('button', {
        name: 'Asignar Área',
      }),
    );
    const asignar = await screen.findByRole('dialog');
    await userEvent.selectOptions(within(asignar).getByLabelText('Área'), 'c1');
    const dialogo = asignar;
    // La persona ya viene fijada desde su fila: no se vuelve a elegir.
    expect(within(dialogo).getByDisplayValue('Marta Paredes')).toHaveAttribute('readonly');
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

  it('quien no administra el sistema no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/administracion/personas');
    expect(await screen.findByText('Sin Acceso', { selector: 'p' })).toBeInTheDocument();
  });
});
