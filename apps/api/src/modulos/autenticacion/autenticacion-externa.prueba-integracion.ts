import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RespuestaAutenticacion } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { TOKEN_CLIENTE_LDAP, type ClienteLdap } from './ldap.servicio.js';
import { areaDePrueba } from '../../soporte-pruebas/fabricas.js';

const BASE = '/api/v1/administracion';
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
let admin: Conexion;

const configuracion = {
  cuentasLocales: true,
  ldap: {
    habilitado: true,
    url: 'ldaps://dc.coac.test:636',
    starttls: false,
    baseBusqueda: 'DC=coac,DC=test',
    filtroUsuario: '(sAMAccountName={usuario})',
    cuentaServicioDn: 'CN=sigaud,OU=Servicios,DC=coac,DC=test',
    verificarCertificado: true,
  },
  politicaDobleFactor: 'roles_auditoria_y_administrador',
  inactividadMinutos: 30,
  ldapContrasenaServicio: 'secreto-de-servicio',
};

async function guardarConfiguracion(cambios: object = {}): Promise<number> {
  const respuesta = await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, {
    ...configuracion,
    ...cambios,
  });
  return respuesta.estado;
}

const clienteLdap = (): ClienteLdap => entorno.aplicacion.get(TOKEN_CLIENTE_LDAP);

async function crearCuenta(
  nombreUsuario: string,
  nombreCompleto: string,
  correo: string,
  rol: string,
  origen: string,
) {
  if (origen === 'ldap') {
    // Las cuentas del directorio no se crean a mano: llegan con la sincronización. Aquí se siembran como esa
    // sincronización las deja (origen `ldap`, rol Auditado, sin contraseña de SIGAUD).
    const rolAuditado = await entorno.baseDatos.prisma.rol.findUniqueOrThrow({
      where: { clave: 'auditado' },
    });
    await entorno.baseDatos.prisma.usuario.create({
      data: {
        nombreUsuario,
        nombreCompleto,
        correo,
        origenAutenticacion: 'ldap',
        sincronizadoEn: reloj.ahora(),
        rolUsuario: { create: { rolId: rolAuditado.id } },
      },
    });
    return;
  }
  // Un Auditado representa un área (A-04, ADR-075): se crea el cargo y se asigna a la cuenta.
  const area = await entorno.peticion('POST', `${BASE}/cargos`, admin, {
    area: `Área ${nombreUsuario}`,
  });
  const respuesta = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
    nombreUsuario,
    cargo: 'Auditor de pruebas',
    telefono: '022345678',
    areaPertenenciaId: AREA_PRUEBA,
    oficina: 'Matriz',
    nombreCompleto,
    correo,
    rol,
    origen,
    ...(rol === 'auditado' ? { cargoId: (area.cuerpo.datos as { id: string }).id } : {}),
  });
  expect(respuesta.estado).toBe(201);
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
  admin = await entorno.ingresar('admin');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('configuración de la autenticación externa (RF-104)', () => {
  it('guarda los secretos cifrados y nunca los devuelve', async () => {
    expect(await guardarConfiguracion()).toBe(204);
    const leida = (await entorno.peticion('GET', `${BASE}/configuracion/autenticacion`, admin))
      .cuerpo.datos as RespuestaAutenticacion;
    expect(leida).toMatchObject({ ldapTieneContrasena: true });
    expect(leida.ldap.url).toBe('ldaps://dc.coac.test:636');
    expect(JSON.stringify(leida)).not.toContain('secreto-de');
    const fila = await entorno.baseDatos.prisma.configuracionSistema.findUniqueOrThrow({
      where: { clave: 'autenticacion_secretos' },
    });
    expect(JSON.stringify(fila.valor)).not.toContain('secreto-de');
    const huella = await entorno.baseDatos.prisma.bitacora.findFirst({
      where: { accion: 'configuracion.autenticacion_actualizada' },
      orderBy: { id: 'desc' },
    });
    expect(
      JSON.stringify(huella, (_c, v: unknown) => (typeof v === 'bigint' ? String(v) : v)),
    ).not.toContain('secreto-de');
  });

  it('un secreto que no llega se conserva y habilitar un método incompleto se rechaza', async () => {
    const sinSecretos = { ...configuracion } as Record<string, unknown>;
    delete sinSecretos.ldapContrasenaServicio;
    expect(
      (await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, sinSecretos))
        .estado,
    ).toBe(204);
    expect(
      (
        (await entorno.peticion('GET', `${BASE}/configuracion/autenticacion`, admin)).cuerpo
          .datos as RespuestaAutenticacion
      ).ldapTieneContrasena,
    ).toBe(true);

    const incompleto = await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, {
      ...sinSecretos,
      ldap: { ...configuracion.ldap, baseBusqueda: '', filtroUsuario: '(uid=x)' },
    });
    expect(incompleto.estado).toBe(400);
    expect(await guardarConfiguracion()).toBe(204);
  });

  it('las pruebas del directorio dicen con palabras si funcionan', async () => {
    const cliente = clienteLdap();
    const espia = vi
      .spyOn(cliente, 'probar')
      .mockResolvedValue({ ok: true, mensaje: 'Se encontró a Lucía Cóndor.' });
    const prueba = await entorno.peticion(
      'POST',
      `${BASE}/configuracion/autenticacion/ldap/probar`,
      admin,
      {
        ldap: configuracion.ldap,
        usuarioPrueba: 'lcondor',
      },
    );
    expect(prueba.cuerpo.datos).toMatchObject({ ok: true });
    // Sin contraseña en el cuerpo se usa la guardada, descifrada.
    expect(espia).toHaveBeenCalledWith(
      expect.objectContaining({ url: configuracion.ldap.url }),
      'secreto-de-servicio',
      'lcondor',
    );
    const vacia = await entorno.peticion(
      'POST',
      `${BASE}/configuracion/autenticacion/ldap/probar`,
      admin,
      {
        ldap: { ...configuracion.ldap, url: '', baseBusqueda: '' },
      },
    );
    expect(vacia.cuerpo.datos).toMatchObject({ ok: false });
  });
});

describe('ingreso con el directorio activo (RF-02)', () => {
  it('una cuenta del directorio ingresa si el directorio acepta su contraseña; no hay enlace de contraseña', async () => {
    const correosAntes = await entorno.baseDatos.prisma.mensajeSalida.count();
    await crearCuenta('lcondor', 'Lucía Cóndor', 'lucia.condor@coac.test', 'auditado', 'ldap');
    expect(await entorno.baseDatos.prisma.mensajeSalida.count()).toBe(correosAntes);
    const cliente = clienteLdap();
    const espia = vi
      .spyOn(cliente, 'autenticar')
      .mockImplementation((_config, _servicio, usuario, contrasena) =>
        Promise.resolve(
          usuario === 'lcondor' && contrasena === 'Clave-del-dominio-1'
            ? {
                dn: 'CN=Lucia,OU=Personas,DC=coac,DC=test',
                nombreCompleto: 'Lucía Cóndor',
                correo: 'lucia.condor@coac.test',
              }
            : null,
        ),
      );
    const mala = await entorno.peticion('POST', '/api/v1/autenticacion/ingreso', nuevaConexion(), {
      nombreUsuario: 'lcondor',
      contrasena: 'incorrecta',
    });
    expect(mala.estado).toBe(401);
    const conexion = nuevaConexion();
    const buena = await entorno.peticion('POST', '/api/v1/autenticacion/ingreso', conexion, {
      nombreUsuario: 'LCondor',
      contrasena: 'Clave-del-dominio-1',
    });
    expect(buena.estado).toBe(200);
    // Se busca con el nombre guardado, no con lo que se escribió.
    expect(espia).toHaveBeenLastCalledWith(
      expect.anything(),
      'secreto-de-servicio',
      'lcondor',
      'Clave-del-dominio-1',
    );
    const sesion = (await entorno.peticion('GET', '/api/v1/autenticacion/sesion', conexion)).cuerpo
      .datos as { rol: string };
    expect(sesion.rol).toBe('auditado');
    const usuario = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'lcondor' },
    });
    expect(usuario).toMatchObject({
      origenAutenticacion: 'ldap',
      idExterno: 'CN=Lucia,OU=Personas,DC=coac,DC=test',
      hashContrasena: null,
    });
  });

  it('cinco contraseñas erróneas bloquean la cuenta del directorio igual que una local', async () => {
    await crearCuenta(
      'bloqueable',
      'Persona Bloqueable',
      'bloqueable@coac.test',
      'auditado',
      'ldap',
    );
    const cliente = clienteLdap();
    vi.spyOn(cliente, 'autenticar').mockResolvedValue(null);
    for (let i = 0; i < 5; i += 1) {
      await entorno.peticion('POST', '/api/v1/autenticacion/ingreso', nuevaConexion(), {
        nombreUsuario: 'bloqueable',
        contrasena: 'x',
      });
      reloj.avanzarSegundos(61);
    }
    const bloqueada = await entorno.peticion(
      'POST',
      '/api/v1/autenticacion/ingreso',
      nuevaConexion(),
      { nombreUsuario: 'bloqueable', contrasena: 'x' },
    );
    expect(bloqueada.estado).toBe(423);
  });

  it('un directorio caído no distingue de una contraseña errónea, y un usuario sin cuenta en SIGAUD no entra', async () => {
    const cliente = clienteLdap();
    vi.spyOn(cliente, 'autenticar').mockRejectedValue(new Error('connect ECONNREFUSED'));
    const caido = await entorno.peticion('POST', '/api/v1/autenticacion/ingreso', nuevaConexion(), {
      nombreUsuario: 'lcondor',
      contrasena: 'Clave-del-dominio-1',
    });
    expect(caido.estado).toBe(401);
    const espia = vi
      .spyOn(cliente, 'autenticar')
      .mockResolvedValue({ dn: 'CN=X', nombreCompleto: null, correo: null });
    const desconocido = await entorno.peticion(
      'POST',
      '/api/v1/autenticacion/ingreso',
      nuevaConexion(),
      { nombreUsuario: 'nadie', contrasena: 'x' },
    );
    expect(desconocido.estado).toBe(401);
    expect(espia).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'nadie',
      expect.anything(),
    );
  });

  it('con el directorio deshabilitado sus cuentas dejan de ingresar', async () => {
    const cliente = clienteLdap();
    vi.spyOn(cliente, 'autenticar').mockResolvedValue({
      dn: 'CN=Lucia',
      nombreCompleto: null,
      correo: null,
    });
    expect(await guardarConfiguracion({ ldap: { ...configuracion.ldap, habilitado: false } })).toBe(
      204,
    );
    const sin = await entorno.peticion('POST', '/api/v1/autenticacion/ingreso', nuevaConexion(), {
      nombreUsuario: 'lcondor',
      contrasena: 'Clave-del-dominio-1',
    });
    expect(sin.estado).toBe(401);
    // Una cuenta que se crea a mano es siempre local, aunque se pida otro origen: las del directorio llegan sincronizadas.
    const creada = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      nombreUsuario: 'otra',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Otra Persona',
      correo: 'otra@coac.test',
      rol: 'auditor',
      origen: 'ldap',
    });
    expect(creada.estado).toBe(201);
    const otra = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'otra' },
    });
    expect(otra.origenAutenticacion).toBe('local');
    expect(await guardarConfiguracion()).toBe(204);
  });

  it('una cuenta local no se valida contra el directorio', async () => {
    const cliente = clienteLdap();
    const espia = vi
      .spyOn(cliente, 'autenticar')
      .mockResolvedValue({ dn: 'CN=Cualquiera', nombreCompleto: null, correo: null });
    const respuesta = await entorno.peticion(
      'POST',
      '/api/v1/autenticacion/ingreso',
      nuevaConexion(),
      { nombreUsuario: 'crios', contrasena: 'no-es-la-clave' },
    );
    expect(respuesta.estado).toBe(401);
    expect(espia).not.toHaveBeenCalled();
  });
});
