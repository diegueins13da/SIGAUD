import 'reflect-metadata';
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RespuestaAutenticacion } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { EntraServicio, type FuncionFetch } from './entra.servicio.js';
import { TOKEN_CLIENTE_LDAP, type ClienteLdap } from './ldap.servicio.js';
import { NOMBRE_COOKIE_SESION } from './sesiones.servicio.js';

const BASE = '/api/v1/administracion';
const ORIGEN = 'https://auditoria.coac.test';
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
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
  entra: { habilitado: true, tenantId: 'tenant-1', clientId: 'cliente-1' },
  politicaDobleFactor: 'roles_auditoria_y_administrador',
  inactividadMinutos: 30,
  ldapContrasenaServicio: 'secreto-de-servicio',
  entraSecretoCliente: 'secreto-de-entra',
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
  // Un Auditado representa un área (A-04, ADR-075): se crea el cargo y se asigna a la cuenta.
  const area = await entorno.peticion('POST', `${BASE}/cargos`, admin, {
    area: `Área ${nombreUsuario}`,
  });
  const respuesta = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
    nombreUsuario,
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
    expect(leida).toMatchObject({ ldapTieneContrasena: true, entraTieneSecreto: true });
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
    delete sinSecretos.entraSecretoCliente;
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
    const sinSecreto = await entorno.peticion('PUT', `${BASE}/configuracion/autenticacion`, admin, {
      ...sinSecretos,
      entraSecretoCliente: '',
    });
    expect(sinSecreto.estado).toBe(400);
    expect(await guardarConfiguracion()).toBe(204);
  });

  it('las pruebas del directorio y de Entra dicen con palabras si funcionan', async () => {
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
    // Y no se pueden crear cuentas de un método deshabilitado.
    const creada = await entorno.peticion('POST', `${BASE}/usuarios`, admin, {
      nombreUsuario: 'otra',
      nombreCompleto: 'Otra Persona',
      correo: 'otra@coac.test',
      rol: 'auditor',
      origen: 'ldap',
    });
    expect(creada.estado).toBe(422);
    expect(creada.cuerpo.error.codigo).toBe('METODO_NO_HABILITADO');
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

// ───── Entra ID con un proveedor de identidad falso ─────

const llaves = generarLlaves();
function generarLlaves() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid: 'k1' } };
}
const TID = '11111111-2222-3333-4444-555555555555';
const EMISOR = `https://login.microsoftonline.com/${TID}/v2.0`;

function idToken(claims: Record<string, unknown>, firmante = llaves.privateKey): string {
  const codificar = (valor: object): string =>
    Buffer.from(JSON.stringify(valor)).toString('base64url');
  const segundos = Math.floor(reloj.ahora().getTime() / 1000);
  const cuerpo = `${codificar({ alg: 'RS256', kid: 'k1', typ: 'JWT' })}.${codificar({
    iss: EMISOR,
    aud: 'cliente-1',
    tid: TID,
    iat: segundos,
    nbf: segundos,
    exp: segundos + 3600,
    ...claims,
  })}`;
  return `${cuerpo}.${createSign('RSA-SHA256').update(cuerpo).sign(firmante).toString('base64url')}`;
}

interface Intercambio {
  desafio?: string | undefined;
  llamadasAlToken: number;
  claims: Record<string, unknown>;
  firmante: typeof llaves.privateKey;
}
const intercambio: Intercambio = { llamadasAlToken: 0, claims: {}, firmante: llaves.privateKey };

const proveedorFalso: FuncionFetch = (url, init) => {
  const json = (cuerpo: unknown, estado = 200) =>
    Promise.resolve(
      new Response(JSON.stringify(cuerpo), {
        status: estado,
        headers: { 'content-type': 'application/json' },
      }),
    );
  if (url.endsWith('/.well-known/openid-configuration')) {
    return json({
      issuer: EMISOR,
      authorization_endpoint: 'https://login.microsoftonline.com/tenant-1/oauth2/v2.0/authorize',
      token_endpoint: 'https://login.microsoftonline.com/tenant-1/oauth2/v2.0/token',
      jwks_uri: 'https://login.microsoftonline.com/tenant-1/discovery/v2.0/keys',
    });
  }
  if (url.endsWith('/discovery/v2.0/keys')) return json({ keys: [llaves.jwk] });
  if (url.endsWith('/oauth2/v2.0/token')) {
    intercambio.llamadasAlToken += 1;
    const formulario = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
    const desafioEsperado = createHash('sha256')
      .update(formulario.get('code_verifier') ?? '')
      .digest('base64url');
    if (
      formulario.get('client_secret') !== 'secreto-de-entra' ||
      desafioEsperado !== intercambio.desafio ||
      formulario.get('code') !== 'codigo-bueno'
    ) {
      return json({ error: 'invalid_grant' }, 400);
    }
    return json({ id_token: idToken(intercambio.claims, intercambio.firmante) });
  }
  return json({}, 404);
};

/** Recorre el ingreso: inicio → Microsoft (falso) → retorno. Devuelve a dónde se redirige al final y la cookie de sesión. */
async function ingresarPorEntra(
  claims: Record<string, unknown>,
  opciones: {
    state?: string;
    codigo?: string;
    firmante?: typeof llaves.privateKey;
    sinCookie?: boolean;
  } = {},
) {
  const inicio = await entorno.aplicacion.inject({
    method: 'GET',
    url: '/api/v1/autenticacion/entra/inicio',
  });
  expect(inicio.statusCode).toBe(302);
  const destino = new URL(String(inicio.headers.location));
  const cookieFlujo = inicio.cookies.find((c) => c.name === 'sigaud_entra');
  intercambio.desafio = destino.searchParams.get('code_challenge') ?? undefined;
  intercambio.claims = { nonce: destino.searchParams.get('nonce'), ...claims };
  intercambio.firmante = opciones.firmante ?? llaves.privateKey;
  const retorno = await entorno.aplicacion.inject({
    method: 'GET',
    url: `/api/v1/autenticacion/entra/retorno?code=${opciones.codigo ?? 'codigo-bueno'}&state=${opciones.state ?? destino.searchParams.get('state') ?? ''}`,
    headers:
      opciones.sinCookie || !cookieFlujo ? {} : { cookie: `sigaud_entra=${cookieFlujo.value}` },
  });
  return {
    inicio,
    destino,
    retorno,
    cookieSesion: retorno.cookies.find((c) => c.name === NOMBRE_COOKIE_SESION)?.value,
  };
}

describe('ingreso con Microsoft Entra ID (RF-03)', () => {
  beforeAll(async () => {
    const entra: { buscar: FuncionFetch } = entorno.aplicacion.get(EntraServicio);
    entra.buscar = proveedorFalso;
    await guardarConfiguracion();
    await crearCuenta('rcastro', 'Rosa Castro', 'rosa.castro@coac.test', 'auditado', 'entra');
  });

  it('manda a Microsoft con PKCE, state y nonce, y la dirección de retorno de SIGAUD', async () => {
    const inicio = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/entra/inicio',
    });
    expect(inicio.statusCode).toBe(302);
    const url = new URL(String(inicio.headers.location));
    expect(url.origin + url.pathname).toBe(
      'https://login.microsoftonline.com/tenant-1/oauth2/v2.0/authorize',
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'cliente-1',
      response_type: 'code',
      code_challenge_method: 'S256',
      redirect_uri: `${ORIGEN}/api/v1/autenticacion/entra/retorno`,
    });
    expect(url.searchParams.get('state')?.length).toBeGreaterThan(20);
    const cookie = inicio.cookies.find((c) => c.name === 'sigaud_entra');
    expect(cookie).toMatchObject({
      httpOnly: true,
      sameSite: 'Lax',
      path: '/api/v1/autenticacion/entra',
    });
  });

  it('la persona registrada ingresa con el rol que le dio SIGAUD, y su oid queda guardado', async () => {
    const { retorno, cookieSesion } = await ingresarPorEntra({
      oid: 'oid-rosa',
      email: 'ROSA.CASTRO@coac.test',
      name: 'Rosa Castro',
    });
    expect(retorno.statusCode).toBe(302);
    expect(retorno.headers.location).toBe('/');
    expect(cookieSesion).toBeTruthy();
    const sesion = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/sesion',
      headers: { cookie: `${NOMBRE_COOKIE_SESION}=${cookieSesion ?? ''}` },
    });
    const datosSesion: { datos: { rol: string; usuario: { nombreUsuario: string } } } =
      sesion.json();
    expect(datosSesion.datos).toMatchObject({
      rol: 'auditado',
      usuario: { nombreUsuario: 'rcastro' },
    });
    expect(
      (
        await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
          where: { nombreUsuario: 'rcastro' },
        })
      ).idExterno,
    ).toBe('oid-rosa');
    // La próxima vez se reconoce por el oid aunque cambie su correo.
    const otra = await ingresarPorEntra({ oid: 'oid-rosa', email: 'otro.correo@coac.test' });
    expect(otra.retorno.headers.location).toBe('/');
  });

  it('quien no tiene cuenta en SIGAUD, o la tiene de otro tipo, no entra', async () => {
    const sinCuenta = await ingresarPorEntra({ oid: 'oid-extraño', email: 'extrano@otra.test' });
    expect(sinCuenta.retorno.headers.location).toBe('/ingreso?error=entra_sin_cuenta');
    expect(sinCuenta.cookieSesion).toBeUndefined();
    // La cuenta local de Carolina existe, pero no es de Entra.
    const local = await ingresarPorEntra({ oid: 'oid-carolina', email: 'carolina.rios@coac.test' });
    expect(local.retorno.headers.location).toBe('/ingreso?error=entra_sin_cuenta');
  });

  it('rechaza un state distinto, un código inválido, una cookie ausente y un token mal firmado o con otro nonce', async () => {
    const motivo = (r: { retorno: { headers: Record<string, unknown> } }): string =>
      String(r.retorno.headers.location);
    expect(
      motivo(
        await ingresarPorEntra(
          { oid: 'oid-rosa', email: 'rosa.castro@coac.test' },
          { state: 'otro-state' },
        ),
      ),
    ).toBe('/ingreso?error=entra_invalido');
    expect(
      motivo(
        await ingresarPorEntra(
          { oid: 'oid-rosa', email: 'rosa.castro@coac.test' },
          { codigo: 'codigo-malo' },
        ),
      ),
    ).toBe('/ingreso?error=entra_invalido');
    expect(
      motivo(
        await ingresarPorEntra(
          { oid: 'oid-rosa', email: 'rosa.castro@coac.test' },
          { sinCookie: true },
        ),
      ),
    ).toBe('/ingreso?error=entra_invalido');
    const ajena = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    expect(
      motivo(
        await ingresarPorEntra(
          { oid: 'oid-rosa', email: 'rosa.castro@coac.test' },
          { firmante: ajena },
        ),
      ),
    ).toBe('/ingreso?error=entra_invalido');
    expect(
      motivo(
        await ingresarPorEntra({ oid: 'oid-rosa', email: 'rosa.castro@coac.test', nonce: 'otro' }),
      ),
    ).toBe('/ingreso?error=entra_invalido');
    expect(
      motivo(
        await ingresarPorEntra({
          oid: 'oid-rosa',
          email: 'rosa.castro@coac.test',
          tid: 'otro-inquilino',
        }),
      ),
    ).toBe('/ingreso?error=entra_invalido');
  });

  it('si la persona cancela en Microsoft vuelve con un aviso, y un flujo vencido no sirve', async () => {
    const cancelado = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/entra/retorno?error=access_denied',
    });
    expect(cancelado.headers.location).toBe('/ingreso?error=entra_cancelado');
    const inicio = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/entra/inicio',
    });
    const cookie = inicio.cookies.find((c) => c.name === 'sigaud_entra')?.value ?? '';
    const state = new URL(String(inicio.headers.location)).searchParams.get('state') ?? '';
    reloj.avanzarMinutos(11);
    const vencido = await entorno.aplicacion.inject({
      method: 'GET',
      url: `/api/v1/autenticacion/entra/retorno?code=codigo-bueno&state=${state}`,
      headers: { cookie: `sigaud_entra=${cookie}` },
    });
    expect(vencido.headers.location).toBe('/ingreso?error=entra_invalido');
  });

  it('con Entra deshabilitado no hay inicio de sesión y la lista de métodos lo refleja', async () => {
    // El tiempo que pasó en la prueba anterior venció la confirmación de identidad.
    await entorno.peticion('POST', '/api/v1/autenticacion/reautenticar', admin, {
      contrasena: 'demo',
    });
    expect(
      await guardarConfiguracion({ entra: { ...configuracion.entra, habilitado: false } }),
    ).toBe(204);
    const inicio = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/entra/inicio',
    });
    expect(inicio.headers.location).toBe('/ingreso?error=entra_no_disponible');
    const proveedores = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/proveedores',
    });
    const lista: { datos: object } = proveedores.json();
    expect(lista.datos).toEqual({ local: true, ldap: true, entra: false });
  });
});
