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
  areaPertenencia: null,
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

  it('no hay pestañas: las áreas se abren desde Personas, en su propia ventana', async () => {
    instalarServidorFalso(SERVIDOR);
    renderizarAplicacion('/administracion/personas');
    expect(await screen.findByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
    expect(await screen.findByText('Carolina Ríos')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Áreas' }));
    const ventana = await screen.findByRole('dialog');
    expect(await within(ventana).findByText('Tesorería')).toBeInTheDocument();
    expect(within(ventana).getByRole('button', { name: 'Nuevo cargo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nueva persona' })).not.toBeInTheDocument();
  });

  it('los enlaces viejos siguen sirviendo: /cargos lleva a Personas', async () => {
    instalarServidorFalso(SERVIDOR);
    renderizarAplicacion('/administracion/cargos');
    expect(await screen.findByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
    expect(await screen.findByText('Carolina Ríos')).toBeInTheDocument();
  });

  it('el menú tiene una sola opción para las dos cosas', async () => {
    instalarServidorFalso(SERVIDOR);
    renderizarAplicacion('/administracion/personas');
    expect(await screen.findByRole('link', { name: 'Personas y áreas' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios y Roles' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Cargos y titulares' })).not.toBeInTheDocument();
  });
});

describe('usuarios (RF-100)', () => {
  const cargoDePrueba = (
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
  const llenarAltaBasica = async (
    dialogo: HTMLElement,
    nombre: string,
    usuario: string,
    correo: string,
  ) => {
    await userEvent.type(within(dialogo).getByLabelText('Nombre completo'), nombre);
    await userEvent.type(within(dialogo).getByLabelText('Usuario'), usuario);
    await userEvent.type(within(dialogo).getByLabelText('Correo'), correo);
    await userEvent.type(within(dialogo).getByLabelText('Cargo'), 'Auditor');
    await userEvent.type(within(dialogo).getByLabelText('Teléfono'), '022345678');
    await userEvent.type(within(dialogo).getByLabelText('Oficina'), 'Matriz');
  };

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
    expect(await screen.findByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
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

  it('crea a una persona en su área de pertenencia, con un rol que no es Auditado, y avisa que se envió la invitación', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [cargoDePrueba('c-teso', 'Tesorería', null)] } },
      [`POST ${BASE}/usuarios`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    // El Auditado no es un rol que se elige: lo da el área que la persona responde (ADR-099).
    expect(
      within(dialogo).queryByRole('option', { name: 'Área auditada' }),
    ).not.toBeInTheDocument();
    await llenarAltaBasica(dialogo, 'Lucía Cóndor', 'lcondor', 'lucia@ejemplo.test');
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Área de pertenencia'),
      'Tesorería',
    );
    await userEvent.selectOptions(within(dialogo).getByLabelText('Rol'), 'auditor');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    expect(
      await screen.findByText(/Se envió la invitación a lucia@ejemplo.test/),
    ).toBeInTheDocument();
    const envio = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`);
    expect(envio?.cuerpo).toMatchObject({
      nombreUsuario: 'lcondor',
      rol: 'auditor',
      areaPertenenciaId: 'c-teso',
      cargo: 'Auditor',
      telefono: '022345678',
      oficina: 'Matriz',
    });
    expect(envio?.cuerpo).not.toHaveProperty('cargoId');
  });

  it('la fila muestra el área de pertenencia y el área que responde; editar abre la ventana directamente', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: {
          datos: [
            usuario({ areaPertenencia: { id: 'c-teso', area: 'Tesorería' }, areas: ['Cartera'] }),
          ],
        },
      },
      [`GET ${BASE}/roles`]: ROLES,
    });
    renderizarAplicacion('/administracion/usuarios');
    expect(await screen.findByText('Tesorería')).toBeInTheDocument();
    expect(screen.getByText('Responde por: Cartera')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Editar datos y rol: Carolina Ríos' }),
    );
    const ventana = await screen.findByRole('dialog');
    expect(
      within(ventana).getByRole('heading', { name: 'Editar Carolina Ríos' }),
    ).toBeInTheDocument();
  });

  it('se puede elegir un área que la persona responde al crearla; el rol Auditado lo da esa área', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: {
        cuerpo: {
          datos: [
            cargoDePrueba('c-libre', 'Tesorería', null),
            cargoDePrueba('c-ocupado', 'Cartera', {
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
    await llenarAltaBasica(dialogo, 'Carolina Ríos', 'crios', 'carolina@ejemplo.test');
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Área de pertenencia'),
      'Cartera',
    );
    const responde = within(dialogo).getByLabelText('Responde por el área');
    // Las áreas que ya tienen responsable aparecen atenuadas y dicen quién es.
    expect(
      within(responde).getByRole('option', { name: 'Cartera — titular: Marta' }),
    ).toBeDisabled();
    await userEvent.selectOptions(responde, 'Tesorería');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    await screen.findByText(/Se envió la invitación/);
    const envio = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`);
    expect(envio?.cuerpo).toMatchObject({
      rol: 'usuario',
      areaPertenenciaId: 'c-ocupado',
      cargoId: 'c-libre',
    });
  });

  it('el área que responde puede venir del catálogo aunque no exista como cargo', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [cargoDePrueba('c-base', 'Operaciones', null)] } },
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
    await llenarAltaBasica(dialogo, 'Rosa Tesorera', 'rtesorera', 'rosa@ejemplo.test');
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Área de pertenencia'),
      'Operaciones',
    );
    const responde = within(dialogo).getByLabelText('Responde por el área');
    await within(responde).findByRole('option', { name: /Tesorería/ });
    await userEvent.selectOptions(responde, 'Tesorería · Tesorero');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    await screen.findByText(/Se envió la invitación/);
    const cuerpo = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`)?.cuerpo;
    expect(cuerpo).toMatchObject({
      rol: 'usuario',
      areaPertenenciaId: 'c-base',
      areaSugeridaId: 's-teso',
    });
    expect(cuerpo).not.toHaveProperty('cargoId');
  });

  it('sin área que responder, la persona se guarda como Usuario y no se envía ningún área de responsable', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [cargoDePrueba('c-base', 'Operaciones', null)] } },
      [`POST ${BASE}/usuarios`]: { estado: 201, cuerpo: { datos: { id: 'nuevo' } } },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await llenarAltaBasica(dialogo, 'Rosa Auditora', 'rauditora', 'rosa@ejemplo.test');
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Área de pertenencia'),
      'Operaciones',
    );
    await userEvent.selectOptions(within(dialogo).getByLabelText('Rol'), 'auditor');
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    await screen.findByText(/Se envió la invitación/);
    const cuerpo = llamadas.find((l) => l.clave === `POST ${BASE}/usuarios`)?.cuerpo;
    expect(cuerpo).toMatchObject({ rol: 'auditor', areaPertenenciaId: 'c-base' });
    expect(cuerpo).not.toHaveProperty('areaSugeridaId');
    expect(cuerpo).not.toHaveProperty('cargoId');
  });

  it('SoD-1: dice con palabras que la persona ya tiene una cuenta con otro rol', async () => {
    instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: { cuerpo: { datos: [] } },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: { cuerpo: { datos: [cargoDePrueba('c-base', 'Operaciones', null)] } },
      [`POST ${BASE}/usuarios`]: errorApi(422, 'UN_ROL_POR_PERSONA'),
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva persona' }));
    const dialogo = await screen.findByRole('dialog');
    await llenarAltaBasica(dialogo, 'Lucía Cóndor', 'lcondor', 'lucia@ejemplo.test');
    await userEvent.selectOptions(
      await within(dialogo).findByLabelText('Área de pertenencia'),
      'Operaciones',
    );
    await userEvent.selectOptions(within(dialogo).getByLabelText('Rol'), 'auditor');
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
    const identidad = await screen.findByRole('dialog', { name: 'Confirmar Identidad' });
    await userEvent.type(within(identidad).getByLabelText('Su contraseña'), 'demo');
    await userEvent.click(within(identidad).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Doble factor restablecido.')).toBeInTheDocument();
    expect(intentos).toBe(2);
    expect(llamadas.some((l) => l.clave === 'POST /api/v1/autenticacion/reautenticar')).toBe(true);
  });

  it('una persona con áreas o suplencias no se puede desactivar: la ventana lo explica', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: { datos: [usuario({ areas: ['Tesorería', 'Cartera'] })] },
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

    // Se dice qué tiene a su cargo y no se puede confirmar: primero se cambia cada responsable en Áreas.
    expect(
      await within(ventana).findByText(/Esta persona tiene áreas o suplencias a su cargo/),
    ).toBeInTheDocument();
    expect(within(ventana).getByText('Tesorería')).toBeInTheDocument();
    expect(within(ventana).getByText('Cartera')).toBeInTheDocument();
    expect(
      within(ventana).getByText(/Sus suplencias vigentes o próximas \(1\)/),
    ).toBeInTheDocument();
    await userEvent.type(within(ventana).getByLabelText('Motivo'), 'Renunció');
    expect(within(ventana).getByRole('button', { name: 'Desactivar' })).toBeDisabled();
    expect(llamadas.some((l) => l.clave === `POST ${BASE}/usuarios/u1/deshabilitar`)).toBe(false);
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
    expect(within(ventana).queryByText('Áreas a Cargo')).not.toBeInTheDocument();
    await userEvent.type(within(ventana).getByLabelText('Motivo'), 'Se va');
    await userEvent.click(within(ventana).getByRole('button', { name: 'Desactivar' }));
    await screen.findByText(/Cuenta desactivada/);
    expect(
      llamadas.find((l) => l.clave === `POST ${BASE}/usuarios/u1/deshabilitar`)?.cuerpo,
    ).toEqual({ motivo: 'Se va' });
  });

  it('al editar a quien responde por un área, el rol no se cambia a mano y lo dice; su área de pertenencia sí', async () => {
    const { llamadas } = instalarServidorFalso({
      [SESION]: respuestaSesion(sesionDe('administrador')),
      [`GET ${BASE}/usuarios`]: {
        cuerpo: {
          datos: [
            usuario({
              areaPertenencia: { id: 'c-base', area: 'Operaciones' },
              areas: ['Cartera'],
              atributosDirectorio: { cargo: 'Auditora', telefono: '022345678', oficina: 'Matriz' },
            }),
          ],
        },
      },
      [`GET ${BASE}/roles`]: ROLES,
      [`GET ${BASE}/cargos`]: {
        cuerpo: {
          datos: [
            cargoDePrueba('c-base', 'Operaciones', null),
            cargoDePrueba('c-teso', 'Tesorería', null),
          ],
        },
      },
      [`PATCH ${BASE}/usuarios/u1`]: { estado: 204 },
    });
    renderizarAplicacion('/administracion/usuarios');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Editar datos y rol: Carolina Ríos' }),
    );
    const ventana = await screen.findByRole('dialog');
    expect(within(ventana).getByLabelText('Rol')).toBeDisabled();
    expect(within(ventana).getByText(/Responde por: Cartera/)).toBeInTheDocument();
    await userEvent.selectOptions(
      within(ventana).getByLabelText('Área de pertenencia'),
      'Tesorería',
    );
    await userEvent.click(within(ventana).getByRole('button', { name: 'Guardar cambios' }));
    await screen.findByText('Cambios guardados.');
    const cuerpo = llamadas.find((l) => l.clave === `PATCH ${BASE}/usuarios/u1`)?.cuerpo;
    expect(cuerpo).toMatchObject({ areaPertenenciaId: 'c-teso' });
    expect(cuerpo).not.toHaveProperty('rol');
  });

  it('quien no administra ni asigna responsables no entra', async () => {
    instalarServidorFalso({ [SESION]: respuestaSesion(sesionDe('auditor')) });
    renderizarAplicacion('/administracion/usuarios');
    expect(await screen.findByText('Sin Acceso', { selector: 'p' })).toBeInTheDocument();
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

describe('área de pertenencia obligatoria; el Auditado lo da el área que responde (ADR-099)', () => {
  it('una cuenta local no se guarda hasta completar sus datos, y lo dice', async () => {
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
    await userEvent.click(
      within(dialogo).getByRole('button', { name: 'Crear y enviar invitación' }),
    );
    expect(
      await within(dialogo).findByText(
        /Falta completar: Área de pertenencia, Cargo, Teléfono, Oficina/,
      ),
    ).toBeInTheDocument();
    expect(llamadas.some((l) => l.clave === `POST ${BASE}/usuarios`)).toBe(false);
  });
});
