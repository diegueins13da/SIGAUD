import type {
  RespuestaCargo,
  RespuestaReglaAlerta,
  RespuestaSistema,
  RespuestaSmtp,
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
const BASE = '/api/v1/administracion';

const usuario = (extra: Partial<RespuestaUsuario> = {}): RespuestaUsuario => ({
  id: 'u1',
  nombreUsuario: 'crios',
  nombreCompleto: 'Carolina Ríos',
  correo: 'carolina@ejemplo.test',
  origenAutenticacion: 'local',
  rol: { clave: 'auditado', nombre: 'Área auditada', claveBase: 'auditado' },
  activo: true,
  bloqueado: false,
  dobleFactorInscrito: false,
  requiereDobleFactor: false,
  auditorAdicional: false,
  sinContrasena: false,
  ultimoIngresoEn: '2027-03-01T15:00:00.000Z',
  areas: [],
  atributosDirectorio: null,
  sincronizadoEn: null,
  editable: true,
  version: 1,
  ...extra,
});

const ROLES = {
  cuerpo: {
    datos: [
      { clave: 'auditor', nombre: 'Auditor', claveBase: 'auditor' },
      { clave: 'auditado', nombre: 'Área auditada', claveBase: 'auditado' },
    ],
  },
};

describe('personas y áreas en una sola pantalla (ADR-070)', () => {
  const cargo: RespuestaCargo = {
    id: 'c1',
    area: 'Tesorería',
    denominacion: 'Tesorero',
    aliasCorreo: null,
    nombreJefe: null,
    correoJefe: null,
    usaParaHallazgos: true,
    origen: 'local',
    version: 1,
    titular: null,
    suplencias: [],
    hallazgosAbiertos: 0,
    hallazgosTotales: 0,
  };
  const SERVIDOR = {
    [SESION]: respuestaSesion(sesionDe('administrador')),
    [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [usuario()] } },
    [`GET ${BASE}/roles`]: ROLES,
    [`GET ${BASE}/cargos`]: { cuerpo: { datos: [cargo] } },
  };

  it('tiene dos pestañas: se empieza en Personas y se pasa a Áreas sin salir de la pantalla', async () => {
    instalarServidorFalso(SERVIDOR);
    renderizarAplicacion('/administracion/personas');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Personas y áreas' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('tab', { name: 'Personas', selected: true }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Carolina Ríos')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Áreas' }));
    expect(await screen.findByText('Tesorería')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo cargo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva persona' })).not.toBeInTheDocument();
  });

  it('los enlaces viejos siguen sirviendo: /usuarios abre Personas y /cargos abre Áreas', async () => {
    instalarServidorFalso(SERVIDOR);
    renderizarAplicacion('/administracion/cargos');
    expect(await screen.findByRole('tab', { name: 'Áreas', selected: true })).toBeInTheDocument();
    expect(await screen.findByText('Tesorería')).toBeInTheDocument();
  });

  it('el menú tiene una sola opción para las dos cosas', async () => {
    instalarServidorFalso(SERVIDOR);
    renderizarAplicacion('/administracion/personas');
    expect(await screen.findByRole('link', { name: 'Personas y áreas' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios y roles' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cargos y titulares' })).not.toBeInTheDocument();
  });
});

describe('usuarios (RF-100)', () => {
  it('lista a las personas con su estado y abre el panel con sus acciones', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: {
          datos: [
            usuario(),
            usuario({
              id: 'u2',
              nombreUsuario: 'nuevo',
              nombreCompleto: 'Persona Nueva',
              sinContrasena: true,
              ultimoIngresoEn: null,
            }),
            usuario({
              id: 'u3',
              nombreUsuario: 'baja',
              nombreCompleto: 'Persona Baja',
              activo: false,
            }),
          ],
        },
      },
      [`GET ${BASE}/roles`]: ROLES,
    });
    renderizarAplicacion('/administracion/usuarios');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Personas y áreas' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Carolina Ríos')).toBeInTheDocument();
    expect(screen.getByText('Invitación pendiente')).toBeInTheDocument();
    // «Desactivado» aparece también como opción del filtro: se busca dentro de la tabla.
    expect(within(screen.getByRole('table')).getByText('Desactivado')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Carolina Ríos/ }));
    const panel = await screen.findByRole('dialog');
    expect(within(panel).getByRole('button', { name: 'Editar datos y rol' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Desactivar la cuenta' })).toBeInTheDocument();
    // Sin doble factor registrado no hay nada que restablecer.
    expect(
      within(panel).queryByRole('button', { name: 'Restablecer el doble factor' }),
    ).not.toBeInTheDocument();
  });

  it('crea a una persona con un solo rol y avisa que se envió la invitación', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`POST ${BASE}/usuarios`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), 'Lucía Cóndor');
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), 'lcondor');
    await userEvent.type(within(dialogo).getByLabelText('Correo'), 'lucia@ejemplo.test');
    await userEvent.selectOptions(await within(dialogo).findByLabelText('Rol'), 'auditado');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    expect(
      await screen.findByText(/Se envió la invitación a lucia@ejemplo.test/),
    ).toBeInTheDocument();
    const envio = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`);
    expect(envio?.cuerpo).toMatchObject({ nombreUsuario: 'lcondor', rol: 'auditado' });
  });

  it('editar es un botón de la fila que abre la ventana directamente, sin pasar por el panel', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: { datos: [usuario({ areas: ['Tesorería', 'Cartera'] })] },
      },
      [`GET ${BASE}/roles`]: ROLES,
    });
    renderizarAplicacion('/administracion/usuarios');
    // La fila muestra el área de la persona.
    expect(await screen.findByText('Tesorería, Cartera')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Editar datos y rol: Carolina Ríos' }),
    );
    const ventana = await screen.findByRole('dialog');
    expect(
      within(ventana).getByRole('heading', { name: 'Editar a Carolina Ríos' }),
    ).toBeInTheDocument();
  });

  it('al crear un Auditado se le puede dar un área que aún no tiene titular', async () => {
    const cargoDe = (
      id: string,
      area: string,
      titular: RespuestaCargo['titular'],
    ): RespuestaCargo => ({
      id,
      area,
      denominacion: '',
      aliasCorreo: null,
      nombreJefe: null,
      correoJefe: null,
      usaParaHallazgos: true,
      origen: 'local',
      version: 1,
      titular,
      suplencias: [],
      hallazgosAbiertos: 0,
      hallazgosTotales: 0,
    });
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: {
        cuerpo: {
          datos: [
            cargoDe('c-libre', 'Tesorería', null),
            cargoDe('c-ocupado', 'Cartera', {
              id: 't',
              nombre: 'Marta',
              correo: 'marta@ejemplo.test',
              desde: '2027-01-01',
            }),
          ],
        },
      },
      [`POST ${BASE}/usuarios`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), 'Lucía Cóndor');
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), 'lcondor');
    await userEvent.type(within(dialogo).getByLabelText('Correo'), 'lucia@ejemplo.test');
    // El área se ve siempre y se puede cargar aunque todavía no se haya elegido rol.
    expect(within(dialogo).getByLabelText('Área')).toBeEnabled();
    // Con un rol que no es Auditado queda desactivada y dice por qué.
    await userEvent.selectOptions(await within(dialogo).findByLabelText('Rol'), 'auditor');
    expect(within(dialogo).getByLabelText('Área')).toBeDisabled();
    expect(
      within(dialogo).getByText(/Solo las personas con el rol de Auditado/),
    ).toBeInTheDocument();
    await userEvent.selectOptions(within(dialogo).getByLabelText('Rol'), 'auditado');
    const area = await within(dialogo).findByLabelText('Área');
    expect(area).toBeEnabled();
    // Se ven todas las áreas ya creadas; la que tiene titular aparece atenuada y dice quién es.
    expect(within(area).getByRole('option', { name: 'Tesorería' })).toBeEnabled();
    const ocupada = within(area).getByRole('option', { name: 'Cartera — titular: Marta' });
    expect(ocupada).toBeDisabled();
    await userEvent.selectOptions(area, 'Tesorería');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    await screen.findByText(/Se envió la invitación/);
    const envio = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`);
    expect(envio?.cuerpo).toMatchObject({ rol: 'auditado', cargoId: 'c-libre' });
  });

  it('el área se carga del catálogo aunque no exista como cargo, y al elegirla el rol pasa a Auditado', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/cargos/areas-sugeridas`]: {
        cuerpo: {
          datos: [
            {
              id: 's-teso',
              nombre: 'Tesorería',
              denominacion: 'Tesorero',
              descripcion: 'Efectivo, bancos, liquidez y pagos.',
              existe: false,
            },
            {
              id: 's-conta',
              nombre: 'Contabilidad',
              denominacion: 'Contador General',
              descripcion: 'Registros contables.',
              existe: true,
            },
          ],
        },
      },
      [`POST ${BASE}/usuarios`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), 'Lucía Cóndor');
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), 'lcondor');
    await userEvent.type(within(dialogo).getByLabelText('Correo'), 'lucia@ejemplo.test');
    const area = await within(dialogo).findByLabelText('Área');
    // Se ofrece el catálogo (menos lo que ya es un cargo) y se avisa que el área se crea al guardar.
    const opcion = await within(area).findByRole('option', {
      name: 'Tesorería · Tesorero',
    });
    expect(within(area).queryByRole('option', { name: /Contabilidad/ })).not.toBeInTheDocument();
    // Las áreas nuevas van en su propio grupo, que dice que se crean al guardar.
    expect(
      within(area).getByRole('group', { name: 'Áreas nuevas del catálogo (se crean al guardar)' }),
    ).toContainElement(opcion);
    // Toda persona nueva es Auditado por defecto; al elegir un área, el rol se mantiene en Auditado.
    expect(within(dialogo).getByLabelText('Rol')).toHaveValue('auditado');
    await userEvent.selectOptions(area, opcion);
    expect(within(dialogo).getByLabelText('Rol')).toHaveValue('auditado');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    await screen.findByText(/Se envió la invitación/);
    expect(llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`)?.cuerpo).toMatchObject({
      rol: 'auditado',
      areaSugeridaId: 's-teso',
    });
  });

  it('si después se elige un rol que no es Auditado, el área se descarta y no se envía', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/cargos/areas-sugeridas`]: {
        cuerpo: {
          datos: [
            {
              id: 's-teso',
              nombre: 'Tesorería',
              denominacion: 'Tesorero',
              descripcion: 'x',
              existe: false,
            },
          ],
        },
      },
      [`POST ${BASE}/usuarios`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), 'Rosa Auditora');
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), 'rauditora');
    await userEvent.type(within(dialogo).getByLabelText('Correo'), 'rosa@ejemplo.test');
    const area = await within(dialogo).findByLabelText('Área');
    await within(area).findByRole('option', { name: /Tesorería/ });
    await userEvent.selectOptions(area, 'Tesorería · Tesorero');
    await userEvent.selectOptions(within(dialogo).getByLabelText('Rol'), 'auditor');
    expect(area).toBeDisabled();
    expect(area).toHaveValue('');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    await screen.findByText(/Se envió la invitación/);
    const cuerpo = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`)?.cuerpo;
    expect(cuerpo).toMatchObject({ rol: 'auditor' });
    expect(cuerpo).not.toHaveProperty('areaSugeridaId');
    expect(cuerpo).not.toHaveProperty('cargoId');
  });

  it('SoD-1: dice con palabras que la persona ya tiene una cuenta con otro rol', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`POST ${BASE}/usuarios`]: errorApi(422, 'UN_ROL_POR_PERSONA'),
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), 'Lucía Cóndor');
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), 'lcondor');
    await userEvent.type(within(dialogo).getByLabelText('Correo'), 'lucia@ejemplo.test');
    await userEvent.selectOptions(await within(dialogo).findByLabelText('Rol'), 'auditor');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    expect(await within(dialogo).findByText(/no puede tener los dos roles/i)).toBeInTheDocument();
  });

  it('una acción sensible pide confirmar la identidad y se repite al confirmarla', async () => {
    let intentos = 0;
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [usuario({ dobleFactorInscrito: true })] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`POST ${BASE}/usuarios/u1/restablecer-doble-factor`]: () => {
        intentos += 1;
        return intentos === 1 ? errorApi(403, 'REAUTENTICACION_REQUERIDA') : { estado: 204 };
      },
      'POST /api/v1/autenticacion/reautenticar': { estado: 204 },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: /^Carolina Ríos/ }));
    const panel = await screen.findByRole('dialog');
    await userEvent.click(
      within(panel).getByRole('button', { name: 'Restablecer el doble factor' }),
    );
    const confirmar = (await screen.findAllByRole('dialog')).at(-1);
    if (!confirmar) throw new Error('Falta la ventana de confirmación');
    await userEvent.click(within(confirmar).getByRole('button', { name: 'Restablecer' }));
    const identidad = await screen.findByRole('dialog', { name: 'Confirme su identidad' });
    await userEvent.type(within(identidad).getByLabelText('Su contraseña'), 'demo');
    await userEvent.click(within(identidad).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Doble factor restablecido.')).toBeInTheDocument();
    expect(intentos).toBe(2);
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/autenticacion/reautenticar')).toBe(true);
  });

  it('al desactivar a un titular exige reemplazo donde hay hallazgos abiertos y envía lo elegido', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: {
          datos: [
            usuario({ areas: ['Tesorería', 'Cartera'] }),
            usuario({ id: 'u2', nombreUsuario: 'otra', nombreCompleto: 'Persona Otra' }),
            // No se ofrecen como reemplazo: una cuenta de auditor y una desactivada.
            usuario({
              id: 'u3',
              nombreUsuario: 'auditor',
              nombreCompleto: 'Persona Auditora',
              rol: { clave: 'auditor', nombre: 'Auditor', claveBase: 'auditor' },
            }),
            usuario({
              id: 'u4',
              nombreUsuario: 'baja',
              nombreCompleto: 'Persona Baja',
              activo: false,
            }),
          ],
        },
      },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/usuarios/u1/responsabilidades`]: {
        cuerpo: {
          datos: {
            areas: [
              { cargoId: 'c1', area: 'Tesorería', hallazgosAbiertos: 2, obligatorio: true },
              { cargoId: 'c2', area: 'Cartera', hallazgosAbiertos: 0, obligatorio: false },
            ],
            suplencias: 1,
          },
        },
      },
      [`POST ${BASE}/usuarios/u1/deshabilitar`]: { estado: 204 },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: /^Carolina Ríos/ }));
    const panel = await screen.findByRole('dialog');
    await userEvent.click(within(panel).getByRole('button', { name: 'Desactivar la cuenta' }));
    const ventana = (await screen.findAllByRole('dialog')).at(-1);
    if (!ventana) throw new Error('Falta la ventana de baja');

    // Se explica lo que tiene a su cargo y que sus suplencias se terminan.
    const tesoreria = await within(ventana).findByLabelText(/Reemplazo en Tesorería/);
    expect(within(ventana).getByLabelText(/Reemplazo en Cartera/)).toBeInTheDocument();
    expect(
      within(ventana).getByText(/Sus suplencias vigentes o próximas \(1\)/),
    ).toBeInTheDocument();
    // Solo se ofrecen cuentas activas de Auditado, y no la propia persona.
    expect(
      within(tesoreria)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Elija quién la reemplaza…', 'Persona Otra (otra)']);

    await userEvent.type(within(ventana).getByLabelText('Motivo'), 'Renunció');
    await userEvent.click(within(ventana).getByRole('button', { name: 'Desactivar' }));
    // Sin elegir reemplazo para el área con hallazgos no se envía nada.
    expect(
      await within(ventana).findByText(/Elija quién reemplaza a la persona/),
    ).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === `POST ${BASE}/usuarios/u1/deshabilitar`)).toBe(false);

    await userEvent.selectOptions(tesoreria, 'Persona Otra (otra)');
    await userEvent.click(within(ventana).getByRole('button', { name: 'Desactivar' }));
    await screen.findByText(/Cuenta desactivada/);
    const envio = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios/u1/deshabilitar`);
    expect(envio?.cuerpo).toEqual({
      motivo: 'Renunció',
      reemplazos: [{ cargoId: 'c1', usuarioId: 'u2' }],
    });
  });

  it('una persona sin áreas a su cargo se desactiva sin pedir reemplazo', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [usuario()] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/usuarios/u1/responsabilidades`]: {
        cuerpo: { datos: { areas: [], suplencias: 0 } },
      },
      [`POST ${BASE}/usuarios/u1/deshabilitar`]: { estado: 204 },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: /^Carolina Ríos/ }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Desactivar la cuenta',
      }),
    );
    const ventana = (await screen.findAllByRole('dialog')).at(-1);
    if (!ventana) throw new Error('Falta la ventana de baja');
    expect(within(ventana).queryByText('Áreas a su cargo')).not.toBeInTheDocument();
    await userEvent.type(within(ventana).getByLabelText('Motivo'), 'Se va');
    await userEvent.click(within(ventana).getByRole('button', { name: 'Desactivar' }));
    await screen.findByText(/Cuenta desactivada/);
    expect(
      llamadas.find((l) => l.clave === `POST ${BASE}/usuarios/u1/deshabilitar`)?.cuerpo,
    ).toEqual({ motivo: 'Se va', reemplazos: [] });
  });

  it('al editar a un Auditado se puede sumar un área sin titular', async () => {
    const cargoLibre: RespuestaCargo = {
      id: 'c-libre',
      area: 'Tesorería',
      denominacion: '',
      aliasCorreo: null,
      nombreJefe: null,
      correoJefe: null,
      usaParaHallazgos: true,
      origen: 'local',
      version: 1,
      titular: null,
      suplencias: [],
      hallazgosAbiertos: 0,
      hallazgosTotales: 0,
    };
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [usuario({ areas: ['Cartera'] })] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [cargoLibre] } },
      [`PATCH ${BASE}/usuarios/u1`]: { estado: 204 },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Editar datos y rol: Carolina Ríos' }),
    );
    const ventana = await screen.findByRole('dialog');
    expect(within(ventana).getByText('Área actual: Cartera.')).toBeInTheDocument();
    await userEvent.selectOptions(await within(ventana).findByLabelText('Área'), 'Tesorería');
    await userEvent.click(within(ventana).getByRole('button', { name: 'Guardar cambios' }));
    await screen.findByText('Cambios guardados.');
    expect(llamadas.find((l) => l.clave === `PATCH ${BASE}/usuarios/u1`)?.cuerpo).toMatchObject({
      cargoId: 'c-libre',
    });
  });

  it('quien no administra el sistema no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('jefatura_auditoria')) });
    renderizarAplicacion('/administracion/usuarios');
    expect(
      await screen.findByText('No tiene acceso a esta sección', { selector: 'p' }),
    ).toBeInTheDocument();
  });
});

describe('correo saliente (RF-102)', () => {
  const smtp: RespuestaSmtp = {
    configurado: true,
    servidor: 'smtp.ejemplo.test',
    puerto: 587,
    tls: false,
    usuario: 'avisos',
    tieneContrasena: true,
    remitente: 'SIGAUD <avisos@ejemplo.test>',
  };

  it('nunca muestra la contraseña y la prueba dice con palabras si funcionó', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/configuracion/smtp`]: { cuerpo: { datos: smtp } },
      [`POST ${BASE}/configuracion/smtp/probar`]: {
        cuerpo: { datos: { ok: false, mensaje: 'connect ECONNREFUSED 127.0.0.1:587' } },
      },
    });
    renderizarAplicacion('/administracion/correo');
    expect(await screen.findByDisplayValue('smtp.ejemplo.test')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toHaveValue('');
    expect(screen.getByText(/Ya hay una guardada/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Probar la conexión' }));
    expect(await screen.findByText(/ECONNREFUSED/)).toBeInTheDocument();
  });
});

describe('reglas de alerta, autenticación y sistema', () => {
  it('muestra cada regla con lo que hace y permite guardarla', async () => {
    const regla: RespuestaReglaAlerta = {
      clave: 'por_vencer',
      habilitada: true,
      dias: 15,
      rolesCopia: [],
      asuntoPlantilla: 'Hallazgo {codigo}: vence en {dias} días',
      cuerpoPlantilla: 'Vence pronto.',
      version: 1,
    };
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/reglas-alerta`]: { cuerpo: { datos: [regla] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`PUT ${BASE}/reglas-alerta/por_vencer`]: { estado: 204 },
    });
    renderizarAplicacion('/administracion/reglas-alerta');
    expect(
      await screen.findByText('Los días indicados antes de la fecha compromiso.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar la regla' }));
    expect(await screen.findByText('Regla guardada.')).toBeInTheDocument();
    expect(
      llamadas.find((l) => l.clave === `PUT ${BASE}/reglas-alerta/por_vencer`)?.cuerpo,
    ).toMatchObject({
      dias: 15,
      version: 1,
    });
  });

  it('la autenticación configura el directorio, prueba la conexión y no pide la contraseña guardada', async () => {
    const base = {
      cuentasLocales: true,
      ldap: {
        habilitado: false,
        url: '',
        starttls: false,
        baseBusqueda: '',
        filtroUsuario: '(sAMAccountName={usuario})',
        cuentaServicioDn: '',
        verificarCertificado: true,
      },
      politicaDobleFactor: 'roles_auditoria_y_administrador',
      inactividadMinutos: 30,
      ldapTieneContrasena: true,
    };
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/configuracion/autenticacion`]: { cuerpo: { datos: base } },
      [`POST ${BASE}/configuracion/autenticacion/ldap/probar`]: {
        cuerpo: { datos: { ok: true, mensaje: 'Se encontró a Lucía Cóndor (lucia@coac.test).' } },
      },
      [`PUT ${BASE}/configuracion/autenticacion`]: { estado: 204 },
    });
    renderizarAplicacion('/administracion/autenticacion');
    expect(await screen.findByLabelText('Servidor')).toBeInTheDocument();
    expect(screen.getByText(/Ya hay una guardada/)).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña de la cuenta de servicio')).toHaveValue('');
    await userEvent.type(screen.getByLabelText('Servidor'), 'ldaps://dc.coac.test:636');
    await userEvent.type(screen.getByLabelText('Buscar a esta persona'), 'lcondor');
    await userEvent.click(screen.getByRole('button', { name: 'Probar la conexión' }));
    expect(await screen.findByText(/Se encontró a Lucía Cóndor/)).toBeInTheDocument();
    const prueba = llamadas.find(
      (l) => l.clave === `POST ${BASE}/configuracion/autenticacion/ldap/probar`,
    );
    expect(prueba?.cuerpo).toMatchObject({
      ldap: { url: 'ldaps://dc.coac.test:636' },
      usuarioPrueba: 'lcondor',
    });
    // Sin escribir contraseñas, el guardado no las envía: se conservan las guardadas.
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Configuración de autenticación guardada.');
    const guardado = llamadas.find((l) => l.clave === `PUT ${BASE}/configuracion/autenticacion`)
      ?.cuerpo as object;
    expect(guardado).not.toHaveProperty('ldapContrasenaServicio');
  });

  it('el estado del sistema resume la versión, el correo y los archivos', async () => {
    const estado: RespuestaSistema = {
      version: '1.2.3',
      zonaHoraria: 'America/Guayaquil',
      urlPublica: 'https://auditoria.ejemplo.test',
      baseDatos: { migracionesAplicadas: 42 },
      correo: {
        configurado: true,
        pendientes: 1,
        fallidos: 2,
        enviados24h: 30,
        ultimoError: 'connect ETIMEDOUT',
      },
      almacenamiento: { configurado: true, escribible: true, libreMb: 20480, totalMb: 102400 },
      sesionesActivas: 4,
      politicaDobleFactor: 'roles_auditoria_y_administrador',
    };
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/sistema`]: { cuerpo: { datos: estado } },
    });
    renderizarAplicacion('/administracion/sistema');
    expect(await screen.findByText('v1.2.3')).toBeInTheDocument();
    expect(screen.getByText('Con fallos')).toBeInTheDocument();
    expect(screen.getByText(/20 GB libres de 100 GB/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar los fallidos' })).toBeInTheDocument();
  });
});

describe('contraseña por enlace', () => {
  it('define la contraseña con el enlace del correo', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'POST /api/v1/autenticacion/contrasena/restablecer': {
        cuerpo: { datos: { restablecida: true } },
      },
    });
    renderizarAplicacion('/restablecer-contrasena?token=abcdefghijklmnopqrstuvwxyz');
    await userEvent.type(await screen.findByLabelText('Contraseña nueva'), 'Clave-Segura-2027-xyz');
    await userEvent.type(screen.getByLabelText('Repita la contraseña'), 'otra-distinta');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar la contraseña' }));
    expect(await screen.findByText('Las dos contraseñas no coinciden.')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Repita la contraseña'));
    await userEvent.type(screen.getByLabelText('Repita la contraseña'), 'Clave-Segura-2027-xyz');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar la contraseña' }));
    expect(await screen.findByText(/Ya puede ingresar/)).toBeInTheDocument();
    expect(
      llamadas.find((l) => l.clave === 'POST /api/v1/autenticacion/contrasena/restablecer')?.cuerpo,
    ).toMatchObject({ token: 'abcdefghijklmnopqrstuvwxyz' });
  });

  it('sin enlace explica qué hacer; el olvido responde siempre lo mismo', async () => {
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'POST /api/v1/autenticacion/contrasena/olvido': {
        estado: 202,
        cuerpo: { datos: { solicitado: true } },
      },
    });
    renderizarAplicacion('/restablecer-contrasena');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Falta el enlace/);
    reiniciarEntorno();
    instalarServidorFalso({
      [SESION]: errorApi(401, 'NO_AUTENTICADO'),
      'POST /api/v1/autenticacion/contrasena/olvido': {
        estado: 202,
        cuerpo: { datos: { solicitado: true } },
      },
    });
    renderizarAplicacion('/olvido-contrasena');
    await userEvent.type(await screen.findByLabelText('Usuario o correo'), 'crios');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar el enlace' }));
    expect(await screen.findByText(/Si existe una cuenta con esos datos/)).toBeInTheDocument();
  });
});

describe('áreas obligatorias para el Auditado (ADR-091)', () => {
  it('el filtro «Pendientes de área» muestra solo los Auditados sin área', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: {
          datos: [
            usuario({ id: 'p1', nombreUsuario: 'pendiente', nombreCompleto: 'Persona Pendiente' }),
            usuario({
              id: 'c1',
              nombreUsuario: 'conarea',
              nombreCompleto: 'Persona Con Área',
              areas: ['Operaciones'],
            }),
          ],
        },
      },
      [`GET ${BASE}/roles`]: ROLES,
    });
    renderizarAplicacion('/administracion/usuarios');
    expect(await screen.findByText('Persona Pendiente')).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Estado' }),
      'Pendientes de área',
    );
    expect(screen.getByText('Persona Pendiente')).toBeInTheDocument();
    expect(screen.queryByText('Persona Con Área')).not.toBeInTheDocument();
  });

  it('crear un Auditado sin área muestra el motivo en el campo del área', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`POST ${BASE}/usuarios`]: {
        estado: 422,
        cuerpo: {
          error: {
            codigo: 'ERROR_VALIDACION',
            mensaje: 'Revise los datos',
            campos: { cargoId: 'AUDITADO_SIN_AREA' },
          },
        },
      },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), 'Sin Área');
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), 'sinarea');
    await userEvent.type(within(dialogo).getByLabelText('Correo'), 'sinarea@ejemplo.test');
    await userEvent.selectOptions(await within(dialogo).findByLabelText('Rol'), 'auditado');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    expect(await within(dialogo).findByText(/El auditado debe tener un área/)).toBeInTheDocument();
    expect(within(dialogo).queryByText(/no es válido/)).not.toBeInTheDocument();
  });
});
