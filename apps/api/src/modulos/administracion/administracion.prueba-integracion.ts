import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  RespuestaAlmacenamiento,
  RespuestaReglaAlerta,
  RespuestaSistema,
  RespuestaSmtp,
  RespuestaUsuario,
} from '@sigaud/shared';
import { areaDePrueba } from '../../soporte-pruebas/fabricas.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/administracion';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
let admin: Conexion;
let jefatura: Conexion;
let auditor: Conexion;

/** Un Auditado representa un área (A-04, ADR-075): el identificador del cargo se pide en `beforeAll`. */
const nueva: {
  nombreUsuario: string;
  nombreCompleto: string;
  correo: string;
  rol: string;
  cargoId?: string;
  cargo: string;
  telefono: string;
  areaPertenenciaId: string;
  oficina: string;
} = {
  nombreUsuario: 'lcondor',
  nombreCompleto: 'Lucía Cóndor',
  correo: 'lucia.condor@ejemplo.test',
  rol: 'usuario',
  cargo: 'Auditor de pruebas',
  telefono: '022345678',
  // Se lee al usarla: el área de prueba se conoce cuando arranca el entorno.
  get areaPertenenciaId() {
    return AREA_PRUEBA;
  },
  oficina: 'Matriz',
};

/** Crea un cargo sin titular y devuelve su identificador. */
async function crearArea(nombre: string): Promise<string> {
  const respuesta = await entorno.peticion('POST', `${BASE}/cargos`, admin, { area: nombre });
  return (respuesta.cuerpo.datos as { id: string }).id;
}

/** Pasa el tiempo suficiente para que el ingreso deje de contar como «acaba de confirmar su identidad». */
function envejecerReautenticacion(): void {
  reloj.avanzarMinutos(10);
}

async function reautenticar(conexion: Conexion): Promise<void> {
  const respuesta = await entorno.peticion('POST', '/api/v1/autenticacion/reautenticar', conexion, {
    contrasena: 'demo',
  });
  expect(respuesta.estado).toBe(204);
}

async function listar(): Promise<RespuestaUsuario[]> {
  return (await entorno.peticion('GET', `${BASE}/usuarios`, admin)).cuerpo
    .datos as RespuestaUsuario[];
}

async function buscar(nombreUsuario: string): Promise<RespuestaUsuario> {
  const usuario = (await listar()).find((u) => u.nombreUsuario === nombreUsuario);
  if (!usuario) throw new Error(`No existe ${nombreUsuario}`);
  return usuario;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
  admin = await entorno.ingresar('admin');
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  nueva.cargoId = await crearArea('Área Lucía');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('administración: permisos', () => {
  it('solo el Administrador entra a personas y roles; la Jefatura no (ADR-101); las acciones sensibles piden reautenticación', async () => {
    for (const ruta of ['usuarios', 'roles']) {
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, nuevaConexion())).estado).toBe(401);
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, jefatura)).estado).toBe(403);
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, auditor)).estado).toBe(403);
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, admin)).estado).toBe(200);
    }
    for (const ruta of ['configuracion/smtp', 'reglas-alerta', 'sistema']) {
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, nuevaConexion())).estado).toBe(401);
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, jefatura)).estado).toBe(403);
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, auditor)).estado).toBe(403);
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, admin)).estado).toBe(200);
    }
    envejecerReautenticacion();
    const sin = await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, {});
    expect(sin.estado).toBe(403);
    expect(sin.cuerpo.error.codigo).toBe('REAUTENTICACION_REQUERIDA');
  });
});

describe('usuarios (RF-100, SoD-1)', () => {
  it('crea una cuenta con un solo rol y envía la invitación por correo', async () => {
    const antes = await entorno.baseDatos.prisma.mensajeSalida.count();
    const respuesta = await entorno.peticion('POST', `${BASE}/usuarios`, admin, nueva);
    expect(respuesta.estado).toBe(201);
    const usuario = await buscar('lcondor');
    // La cuenta nace con un área que responde (cargoId): queda como Auditado (ADR-099).
    expect(usuario.rol.clave).toBe('auditado');
    expect(usuario.sinContrasena).toBe(true);
    expect(usuario.activo).toBe(true);
    expect(await entorno.baseDatos.prisma.mensajeSalida.count()).toBe(antes + 1);
    const correo = await entorno.baseDatos.prisma.mensajeSalida.findFirst({
      orderBy: { creadoEn: 'desc' },
    });
    expect(correo?.destinatarios).toEqual([nueva.correo]);
    expect(correo?.html).toContain('/restablecer-contrasena?token=');
    expect(
      await entorno.baseDatos.prisma.bitacora.count({ where: { accion: 'usuario.creado' } }),
    ).toBeGreaterThan(0);
  });

  it('una cuenta local exige cargo, teléfono y oficina, y los guarda para editarlos (ADR-098)', async () => {
    const base = {
      nombreUsuario: 'faltantes',
      nombreCompleto: 'Persona Faltante',
      correo: 'faltante@ejemplo.test',
      rol: 'auditor',
    };
    const sinDatos = await entorno.peticion('POST', `${BASE}/usuarios`, admin, base);
    expect(sinDatos.estado).toBe(400);
    const vacio = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      ...base,
      cargo: 'Auditor',
      telefono: '',
      oficina: 'Matriz',
    });
    expect(vacio.estado).toBe(400);
    expect(
      await entorno.baseDatos.prisma.usuario.count({ where: { nombreUsuario: 'faltantes' } }),
    ).toBe(0);

    const creada = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      ...base,
      cargo: 'Auditor',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
    });
    expect(creada.estado).toBe(201);
    const id = (creada.cuerpo.datos as { id: string }).id;
    const usuario = await buscar('faltantes');
    expect(usuario.atributosDirectorio).toEqual({
      cargo: 'Auditor',
      telefono: '022345678',
      oficina: 'Matriz',
    });

    const editada = await entorno.peticion('PATCH', `${BASE}/usuarios/${id}`, admin, {
      version: usuario.version,
      oficina: 'Agencia Norte',
    });
    expect(editada.estado).toBe(204);
    expect((await buscar('faltantes')).atributosDirectorio).toEqual({
      cargo: 'Auditor',
      telefono: '022345678',
      oficina: 'Agencia Norte',
    });
  });

  it('la Jefatura crea cuentas locales, queda registrada como quien las creó y no crea Administradores', async () => {
    const creada = await entorno.peticion('POST', `${BASE}/usuarios`, jefatura, {
      nombreUsuario: 'jrios',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Jorge Ríos',
      correo: 'jorge.rios@ejemplo.test',
      rol: 'auditor',
    });
    expect(creada.estado).toBe(201);
    const pvega = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'pvega' },
    });
    const nuevo = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'jrios' },
    });
    expect(nuevo.creadoPor).toBe(pvega.id);
    const registro = await entorno.baseDatos.prisma.bitacora.findFirstOrThrow({
      where: { accion: 'usuario.creado', entidadId: nuevo.id },
    });
    expect(registro.actorId).toBe(pvega.id);

    const admin2 = await entorno.peticion('POST', `${BASE}/usuarios`, jefatura, {
      nombreUsuario: 'otroadmin',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Otro Administrador',
      correo: 'otro.admin@ejemplo.test',
      rol: 'administrador',
    });
    expect(admin2.estado).toBe(403);
    expect(admin2.cuerpo.error.codigo).toBe('VIOLACION_SEGREGACION');

    const auditorCrea = await entorno.peticion('POST', `${BASE}/usuarios`, auditor, {
      nombreUsuario: 'xauditor',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Xavier Auditor',
      correo: 'xavier@ejemplo.test',
      rol: 'usuario',
    });
    expect(auditorCrea.estado).toBe(403);
  });

  it('doble rol: solo la Jefatura, una sola persona a la vez, y se quita desde Usuarios (ADR-085)', async () => {
    const pvega = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'pvega' },
    });
    const jrios = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'jrios' },
    });
    const enlace = (id: string) => `${BASE}/usuarios/${id}`;

    // Quien asigna el segundo rol es el Administrador: la Jefatura no se asigna permisos a sí misma (ADR-085).
    const laJefaturaNoAsigna = await entorno.peticion('PATCH', enlace(pvega.id), jefatura, {
      auditorAdicional: true,
      version: pvega.version,
    });
    expect(laJefaturaNoAsigna.estado).toBe(403);

    // Solo la Jefatura puede tener el segundo rol.
    const noJefatura = await entorno.peticion('PATCH', enlace(jrios.id), admin, {
      auditorAdicional: true,
      version: jrios.version,
    });
    expect(noJefatura.cuerpo.error.codigo).toBe('DOBLE_ROL_REQUIERE_JEFATURA');

    const asignada = await entorno.peticion('PATCH', enlace(pvega.id), admin, {
      auditorAdicional: true,
      version: pvega.version,
    });
    expect(asignada.estado).toBe(204);
    expect(
      await entorno.baseDatos.prisma.dobleRolJefatura.count({ where: { usuarioId: pvega.id } }),
    ).toBe(1);

    // Dar el segundo rol cierra las sesiones de la persona (ADR-085): la Jefatura vuelve a ingresar.
    jefatura = await entorno.ingresar('pvega');

    // Solo una persona a la vez: otra Jefatura no puede recibir el segundo rol mientras esté asignado.
    const segunda = await entorno.peticion('POST', `${BASE}/usuarios`, jefatura, {
      nombreUsuario: 'jdos',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Julia Dos',
      correo: 'julia.dos@ejemplo.test',
      rol: 'jefatura_auditoria',
    });
    expect(segunda.estado).toBe(201);
    const jdos = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'jdos' },
    });
    const yaAsignada = await entorno.peticion('PATCH', enlace(jdos.id), admin, {
      auditorAdicional: true,
      version: jdos.version,
    });
    expect(yaAsignada.cuerpo.error.codigo).toBe('DOBLE_ROL_YA_ASIGNADO');

    // Quitar «También es auditor» borra el segundo rol y la Jefatura sigue siendo Jefatura.
    const pvegaAhora = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'pvega' },
    });
    const quitada = await entorno.peticion('PATCH', enlace(pvega.id), admin, {
      auditorAdicional: false,
      version: pvegaAhora.version,
    });
    expect(quitada.estado).toBe(204);
    expect(await entorno.baseDatos.prisma.dobleRolJefatura.count()).toBe(0);
  });

  it('el enlace de invitación sirve para definir la contraseña y entrar', async () => {
    const correo = await entorno.baseDatos.prisma.mensajeSalida.findFirst({
      where: { destinatarios: { has: nueva.correo } },
      orderBy: { creadoEn: 'desc' },
    });
    const token = /token=([\w-]+)/.exec(correo?.html ?? '')?.[1];
    expect(token).toBeDefined();
    const definida = await entorno.peticion(
      'POST',
      '/api/v1/autenticacion/contrasena/restablecer',
      nuevaConexion(),
      { token, contrasenaNueva: 'Clave-Segura-2027-xyz' },
    );
    expect(definida.estado).toBe(200);
    expect((await buscar('lcondor')).sinContrasena).toBe(false);
  });

  it('SoD-1: la misma persona no puede tener otra cuenta con otro rol', async () => {
    const otraCuenta = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      nombreUsuario: 'lucia2',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'LUCIA   condor',
      correo: 'otra@ejemplo.test',
      rol: 'auditor',
    });
    expect(otraCuenta.estado).toBe(422);
    expect(otraCuenta.cuerpo.error.codigo).toBe('UN_ROL_POR_PERSONA');
  });

  it('rechaza un usuario o un correo repetidos y un rol que no existe', async () => {
    const usuarioRepetido = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      ...nueva,
      nombreUsuario: 'LCONDOR',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Otra Persona',
      correo: 'distinto@ejemplo.test',
    });
    expect(usuarioRepetido.estado).toBe(409);
    const correoRepetido = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      ...nueva,
      nombreUsuario: 'otro',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Otra Persona',
    });
    expect(correoRepetido.estado).toBe(409);
    const sinRol = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      ...nueva,
      nombreUsuario: 'nuevo',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Persona Nueva',
      correo: 'nuevo@ejemplo.test',
      rol: 'no_existe',
    });
    expect(sinRol.estado).toBe(422);
    expect(sinRol.cuerpo.error.codigo).toBe('ROL_NO_EXISTE');
  });

  it('edita con control de versión; quien responde por un área no cambia de rol a mano (ADR-099)', async () => {
    const responsable = await buscar('lcondor');
    const conRol = await entorno.peticion('PATCH', `${BASE}/usuarios/${responsable.id}`, admin, {
      rol: 'gerencia',
      version: responsable.version,
    });
    expect(conRol.estado).toBe(422);
    expect(conRol.cuerpo.error.codigo).toBe('ROL_AUDITADO_DERIVADO');

    // Sin área, la persona sí puede cambiar su rol; una versión vieja responde 409.
    const alta = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      ...nueva,
      nombreUsuario: 'cambio1',
      nombreCompleto: 'Cambia Rol',
      correo: 'cambia.rol@ejemplo.test',
      cargoId: undefined,
    });
    expect(alta.estado).toBe(201);
    const persona = await buscar('cambio1');
    const bien = await entorno.peticion('PATCH', `${BASE}/usuarios/${persona.id}`, admin, {
      rol: 'gerencia',
      version: persona.version,
    });
    expect(bien.estado).toBe(204);
    expect((await buscar('cambio1')).rol.clave).toBe('gerencia');
    const viejo = await entorno.peticion('PATCH', `${BASE}/usuarios/${persona.id}`, admin, {
      rol: 'usuario',
      version: persona.version,
    });
    expect(viejo.estado).toBe(409);
  });

  it('no deja a quien administra sin acceso: ni a sí mismo ni al último Administrador', async () => {
    const yo = await buscar('admin');
    const aMiMismo = await entorno.peticion(
      'POST',
      `${BASE}/usuarios/${yo.id}/deshabilitar`,
      admin,
      {
        motivo: 'prueba',
      },
    );
    expect(aMiMismo.estado).toBe(422);
    expect(aMiMismo.cuerpo.error.codigo).toBe('ACCION_SOBRE_SI_MISMO');
    const cambioDeRol = await entorno.peticion('PATCH', `${BASE}/usuarios/${yo.id}`, admin, {
      rol: 'auditor',
      version: yo.version,
    });
    expect(cambioDeRol.cuerpo.error.codigo).toBe('ACCION_SOBRE_SI_MISMO');
  });

  it('no da de baja a quien tiene un área a su cargo, y sí a quien no tiene ninguna', async () => {
    const colega = await entorno.ingresar('enavarrete');
    const usuario = await buscar('enavarrete');
    const sinMotivo = await entorno.peticion(
      'POST',
      `${BASE}/usuarios/${usuario.id}/deshabilitar`,
      admin,
      {},
    );
    expect(sinMotivo.estado).toBe(400);
    // Es titular de un área: primero se cambia su responsable desde Áreas (ADR-097).
    const conArea = await entorno.peticion(
      'POST',
      `${BASE}/usuarios/${usuario.id}/deshabilitar`,
      admin,
      { motivo: 'Se va' },
    );
    expect(conArea.estado).toBe(422);
    expect(conArea.cuerpo.error.codigo).toBe('TIENE_RESPONSABILIDADES');
    expect((await buscar('enavarrete')).activo).toBe(true);
    expect((await entorno.peticion('GET', '/api/v1/autenticacion/sesion', colega)).estado).toBe(
      200,
    );

    // Sin áreas ni suplencias, la baja cierra sus sesiones.
    const libre = await buscar('amolina');
    const otra = await entorno.ingresar('amolina');
    const baja = await entorno.peticion(
      'POST',
      `${BASE}/usuarios/${libre.id}/deshabilitar`,
      admin,
      { motivo: 'Se va' },
    );
    expect(baja.estado).toBe(204);
    expect((await entorno.peticion('GET', '/api/v1/autenticacion/sesion', otra)).estado).toBe(401);
    expect((await buscar('amolina')).activo).toBe(false);
  });

  it('cierra las sesiones de otra persona y restablece su doble factor (con reautenticación)', async () => {
    envejecerReautenticacion();
    const usuario = await buscar('gortiz');
    const cerradas = await entorno.peticion(
      'POST',
      `${BASE}/usuarios/${usuario.id}/cerrar-sesiones`,
      admin,
    );
    expect(cerradas.estado).toBe(200);
    const sinReautenticar = await entorno.peticion(
      'POST',
      `${BASE}/usuarios/${usuario.id}/restablecer-doble-factor`,
      admin,
    );
    expect(sinReautenticar.cuerpo.error.codigo).toBe('REAUTENTICACION_REQUERIDA');
    await reautenticar(admin);
    expect(
      (
        await entorno.peticion(
          'POST',
          `${BASE}/usuarios/${usuario.id}/restablecer-doble-factor`,
          admin,
        )
      ).estado,
    ).toBe(204);
  });

  it('elimina solo cuentas sin historial', async () => {
    const creada = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      nombreUsuario: 'temporal',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Cuenta Temporal',
      correo: 'temporal@ejemplo.test',
      // Un auditor no representa un área: sin hallazgos ni historial, la cuenta sí se puede eliminar.
      rol: 'auditor',
    });
    const id = (creada.cuerpo.datos as { id: string }).id;
    expect(typeof id).toBe('string');
    const sinHistorial = await entorno.peticion('DELETE', `${BASE}/usuarios/${id}`, admin, {
      motivo: 'Error de alta',
    });
    expect(sinHistorial.estado).toBe(204);
    expect((await listar()).some((u) => u.id === id)).toBe(false);

    const conHistorial = await buscar('amolina');
    const bloqueada = await entorno.peticion(
      'DELETE',
      `${BASE}/usuarios/${conHistorial.id}`,
      admin,
      { motivo: 'Prueba' },
    );
    expect(bloqueada.estado).toBe(422);
    expect(bloqueada.cuerpo.error.codigo).toBe('USUARIO_CON_HISTORIAL');
  });

  it('las cuentas del directorio no se editan ni se eliminan a mano', async () => {
    const rol = await entorno.baseDatos.prisma.rol.findUniqueOrThrow({
      where: { clave: 'auditado' },
    });
    const cuenta = await entorno.baseDatos.prisma.usuario.create({
      data: {
        nombreUsuario: 'delDirectorio',
        nombreCompleto: 'Persona del Directorio',
        origenAutenticacion: 'ldap',
        sincronizadoEn: new Date('2026-11-10T14:00:00Z'),
        rolUsuario: { create: { rolId: rol.id } },
      },
    });
    const edicion = await entorno.peticion('PATCH', `${BASE}/usuarios/${cuenta.id}`, admin, {
      version: 1,
      nombreCompleto: 'Cambiado a mano',
    });
    expect(edicion.estado).toBe(422);
    expect(edicion.cuerpo.error.codigo).toBe('CUENTA_DEL_DIRECTORIO');
    const borrado = await entorno.peticion('DELETE', `${BASE}/usuarios/${cuenta.id}`, admin, {
      motivo: 'Prueba',
    });
    expect(borrado.estado).toBe(422);
    expect(borrado.cuerpo.error.codigo).toBe('CUENTA_DEL_DIRECTORIO');
    const fila = (await listar()).find((u) => u.id === cuenta.id);
    expect(fila).toMatchObject({ editable: false, origenAutenticacion: 'ldap' });
  });

  it('envía un enlace nuevo para definir la contraseña', async () => {
    const usuario = await buscar('psalazar');
    const antes = await entorno.baseDatos.prisma.mensajeSalida.count();
    expect(
      (
        await entorno.peticion(
          'POST',
          `${BASE}/usuarios/${usuario.id}/enviar-enlace-contrasena`,
          admin,
        )
      ).estado,
    ).toBe(204);
    expect(await entorno.baseDatos.prisma.mensajeSalida.count()).toBe(antes + 1);
  });
});

describe('correo saliente (RF-102)', () => {
  it('guarda el servidor sin devolver nunca la contraseña, y la conserva si no se vuelve a enviar', async () => {
    await reautenticar(admin);
    const guardado = await entorno.peticion('PUT', `${BASE}/configuracion/smtp`, admin, {
      servidor: 'smtp.ejemplo.test',
      puerto: 587,
      tls: false,
      usuario: 'avisos',
      contrasena: 'secreto-de-prueba',
      remitente: 'SIGAUD <avisos@ejemplo.test>',
    });
    expect(guardado.estado).toBe(204);
    const leido = (await entorno.peticion('GET', `${BASE}/configuracion/smtp`, admin)).cuerpo
      .datos as RespuestaSmtp;
    expect(leido).toMatchObject({
      configurado: true,
      servidor: 'smtp.ejemplo.test',
      tieneContrasena: true,
    });
    expect(JSON.stringify(leido)).not.toContain('secreto-de-prueba');

    await entorno.peticion('PUT', `${BASE}/configuracion/smtp`, admin, {
      servidor: 'smtp2.ejemplo.test',
      puerto: 465,
      tls: true,
      remitente: 'SIGAUD <avisos@ejemplo.test>',
    });
    const despues = (await entorno.peticion('GET', `${BASE}/configuracion/smtp`, admin)).cuerpo
      .datos as RespuestaSmtp;
    expect(despues).toMatchObject({
      servidor: 'smtp2.ejemplo.test',
      usuario: 'avisos',
      tieneContrasena: true,
    });

    const huella = await entorno.baseDatos.prisma.bitacora.findFirst({
      where: { accion: 'configuracion.smtp_actualizada' },
      orderBy: { id: 'desc' },
    });
    expect(
      JSON.stringify(huella, (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? String(valor) : valor,
      ),
    ).not.toContain('secreto-de-prueba');
  });

  it('la prueba avisa con palabras si no se puede conectar', async () => {
    const prueba = await entorno.peticion('POST', `${BASE}/configuracion/smtp/probar`, admin, {
      servidor: '127.0.0.1',
      puerto: 1,
      tls: false,
      remitente: 'avisos@ejemplo.test',
    });
    expect(prueba.estado).toBe(200);
    expect(prueba.cuerpo.datos).toMatchObject({ ok: false });
  });
});

describe('almacenamiento (RF-103)', () => {
  it('exige una ruta completa, la prueba escribe un archivo y la configuración se guarda', async () => {
    const carpeta = (await import('node:os')).tmpdir();
    const relativa = await entorno.peticion(
      'POST',
      `${BASE}/configuracion/almacenamiento/probar`,
      admin,
      { raiz: 'carpeta/relativa' },
    );
    expect(relativa.cuerpo.datos).toMatchObject({ ok: false });
    const buena = await entorno.peticion(
      'POST',
      `${BASE}/configuracion/almacenamiento/probar`,
      admin,
      { raiz: carpeta },
    );
    expect(buena.cuerpo.datos).toMatchObject({ ok: true });

    const sinRuta = await entorno.peticion('PUT', `${BASE}/configuracion/almacenamiento`, admin, {
      raiz: 'relativa',
    });
    expect(sinRuta.estado).toBe(422);
    const guardada = await entorno.peticion('PUT', `${BASE}/configuracion/almacenamiento`, admin, {
      raiz: carpeta,
      tamanoMaximoMb: 20,
      dominiosSharePoint: ['sharepoint.com'],
    });
    expect(guardada.estado).toBe(204);
    const leida = (await entorno.peticion('GET', `${BASE}/configuracion/almacenamiento`, admin))
      .cuerpo.datos as RespuestaAlmacenamiento;
    expect(leida).toMatchObject({ configurado: true, raiz: carpeta, tamanoMaximoMb: 20 });
  });
});

describe('autenticación (RF-104)', () => {
  it('no deja a todos sin método de ingreso y guarda la política', async () => {
    await reautenticar(admin);
    const sinMetodo = await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, {
      cuentasLocales: false,
      ldap: { habilitado: false },
      entra: { habilitado: false },
      politicaDobleFactor: 'todos',
      inactividadMinutos: 20,
    });
    expect(sinMetodo.estado).toBe(422);
    expect(sinMetodo.cuerpo.error.codigo).toBe('AUTENTICACION_SIN_METODO');
    const bien = await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, {
      cuentasLocales: true,
      ldap: { habilitado: false },
      entra: { habilitado: false },
      politicaDobleFactor: 'roles_auditoria_y_administrador',
      inactividadMinutos: 25,
    });
    expect(bien.estado).toBe(204);
    const leida = (await entorno.peticion('GET', `${BASE}/configuracion/autenticacion`, admin))
      .cuerpo.datos;
    expect(leida).toMatchObject({ inactividadMinutos: 25 });
  });
});

describe('reglas de alerta (RF-70)', () => {
  it('lista las reglas, las edita con versión y rechaza roles de copia que no existen', async () => {
    const reglas = (await entorno.peticion('GET', `${BASE}/reglas-alerta`, admin)).cuerpo
      .datos as RespuestaReglaAlerta[];
    expect(reglas.length).toBeGreaterThanOrEqual(8);
    const regla = reglas.find((r) => r.clave === 'por_vencer');
    if (!regla) throw new Error('Falta la regla por_vencer');
    const cuerpo = {
      habilitada: true,
      dias: 20,
      rolesCopia: ['auditor'],
      asuntoPlantilla: 'Hallazgo {codigo}: vence en {dias} días',
      cuerpoPlantilla: 'Vence pronto.',
      version: regla.version,
    };
    expect(
      (await entorno.peticion('PUT', `${BASE}/reglas-alerta/por_vencer`, admin, cuerpo)).estado,
    ).toBe(204);
    expect(
      (await entorno.peticion('PUT', `${BASE}/reglas-alerta/por_vencer`, admin, cuerpo)).estado,
    ).toBe(409);
    const invalida = await entorno.peticion('PUT', `${BASE}/reglas-alerta/por_vencer`, admin, {
      ...cuerpo,
      rolesCopia: ['inventado'],
      version: regla.version + 1,
    });
    expect(invalida.cuerpo.error.codigo).toBe('ROL_COPIA_INVALIDO');
    const noExiste = await entorno.peticion(
      'PUT',
      `${BASE}/reglas-alerta/no_existe`,
      admin,
      cuerpo,
    );
    expect(noExiste.estado).toBe(404);
  });
});

describe('estado del sistema', () => {
  it('resume la versión, el correo y el almacenamiento, y reencola los correos fallidos', async () => {
    const estado = (await entorno.peticion('GET', `${BASE}/sistema`, admin)).cuerpo
      .datos as RespuestaSistema;
    expect(estado.version).toMatch(/\d+\.\d+\.\d+/);
    expect(estado.correo.configurado).toBe(true);
    expect(estado.almacenamiento.configurado).toBe(true);
    const reintento = await entorno.peticion('POST', `${BASE}/sistema/correo/reintentar`, admin);
    expect(reintento.estado).toBe(200);
  });
});
