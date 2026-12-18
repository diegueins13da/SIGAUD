import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { generateSync } from 'otplib';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esquemaRespuestaSesion } from '@sigaud/shared';
import { Reloj } from '../../comun/reloj.js';
import { resolverConfiguracion } from '../../configuracion/configuracion.js';
import { crearAplicacion } from '../../crear-aplicacion.js';
import { sembrarDemostracion } from '../../prisma/semilla/semilla.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../../soporte-pruebas/base-datos.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';
import { NOMBRE_COOKIE_SESION, hashDeToken } from './sesiones.servicio.js';

/** Reloj controlado por la prueba: el tiempo solo avanza cuando la prueba lo indica. */
class RelojPrueba extends Reloj {
  constructor(private actual: Date) {
    super();
  }
  ahora(): Date {
    return this.actual;
  }
  avanzarMinutos(minutos: number): void {
    this.actual = new Date(this.actual.getTime() + minutos * 60_000);
  }
  avanzarSegundos(segundos: number): void {
    this.actual = new Date(this.actual.getTime() + segundos * 1000);
  }
}

const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
const ORIGEN_PERMITIDO = 'https://auditoria.coac.test';

/** Forma de las respuestas de la API (05 §2): `datos` si salió bien, `error` si no. */
interface CuerpoRespuesta {
  datos: Record<string, unknown>;
  error: {
    codigo: string;
    mensaje: string;
    detalles: Record<string, unknown>;
    campos: Record<string, string>;
  };
}

/** Secreto y códigos de recuperación de la prueba de activación, que reutilizan las siguientes. */
let dobleFactorActivado: { secreto: string; codigos: string[] } | undefined;

function dobleFactorGuardado(): { secreto: string; codigos: string[] } {
  if (!dobleFactorActivado) throw new Error('Primero debe correr la prueba de activación');
  return dobleFactorActivado;
}

let baseDatos: BaseDatosPrueba;
let aplicacion: NestFastifyApplication;

interface Conexion {
  /** Valor de la cookie de sesión, o `undefined` si no hay. */
  cookie: string | undefined;
  tokenCsrf: string | undefined;
}

/** Hace una petición como lo haría el navegador: con la cookie, el token CSRF y el origen. */
async function peticion(
  metodo: 'GET' | 'POST',
  url: string,
  conexion: Conexion,
  cuerpo?: object,
  cabeceras: Record<string, string> = {},
) {
  const respuesta = await aplicacion.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: {
      origin: ORIGEN_PERMITIDO,
      ...(conexion.cookie ? { cookie: `${NOMBRE_COOKIE_SESION}=${conexion.cookie}` } : {}),
      ...(conexion.tokenCsrf ? { 'x-csrf-token': conexion.tokenCsrf } : {}),
      ...cabeceras,
    },
    ...(cuerpo ? { payload: cuerpo } : {}),
  });
  // Igual que un navegador: se queda con la cookie nueva (o la borra si el servidor la anula).
  const nueva = respuesta.cookies.find((cookie) => cookie.name === NOMBRE_COOKIE_SESION);
  if (nueva) conexion.cookie = nueva.value === '' ? undefined : nueva.value;
  const cuerpoJson = (respuesta.body ? JSON.parse(respuesta.body) : {}) as CuerpoRespuesta;
  const tokenCsrf = (cuerpoJson.datos as Partial<CuerpoRespuesta['datos']> | undefined)?.tokenCsrf;
  if (typeof tokenCsrf === 'string') conexion.tokenCsrf = tokenCsrf;
  return { estado: respuesta.statusCode, cuerpo: cuerpoJson, cookies: respuesta.cookies };
}

/** Convierte a texto para buscar valores prohibidos; los enteros grandes (ids) no admiten JSON.stringify. */
const aTexto = (valor: unknown): string =>
  JSON.stringify(valor, (_clave, contenido: unknown) =>
    typeof contenido === 'bigint' ? contenido.toString() : contenido,
  );

const nuevaConexion = (): Conexion => ({ cookie: undefined, tokenCsrf: undefined });

async function ingresar(nombreUsuario: string, contrasena = 'demo', conexion = nuevaConexion()) {
  const respuesta = await peticion('POST', '/autenticacion/ingreso', conexion, {
    nombreUsuario,
    contrasena,
  });
  return { conexion, ...respuesta };
}

async function cambiarPoliticaDobleFactor(politica: 'todos' | 'opcional'): Promise<void> {
  await baseDatos.prisma.configuracionSistema.update({
    where: { clave: 'autenticacion' },
    data: {
      valor: {
        cuentasLocales: true,
        ldap: { habilitado: false },
        entra: { habilitado: false },
        politicaDobleFactor: politica,
        inactividadMinutos: 30,
      },
    },
  });
  aplicacion.get(ConfiguracionAutenticacionServicio).invalidar();
}

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  await sembrarDemostracion(baseDatos.prisma, reloj.ahora());
  const configuracion = resolverConfiguracion(
    {
      SIGAUD_URL_BASE_DATOS: baseDatos.url,
      SIGAUD_CLAVE_MAESTRA: Buffer.alloc(32, 9).toString('base64'),
      SIGAUD_URL_PUBLICA: ORIGEN_PERMITIDO,
    },
    undefined,
    '/tmp',
  );
  aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }), reloj);
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();
}, 120_000);

afterAll(async () => {
  await aplicacion.close();
  await baseDatos.eliminar();
});

beforeEach(async () => {
  // Cada prueba empieza con el límite de ingresos libre y con el doble factor opcional.
  reloj.avanzarMinutos(5);
  await cambiarPoliticaDobleFactor('opcional');
});

describe('ingreso con usuario y contraseña (RF-01)', () => {
  it('permite ingresar y entrega una cookie HttpOnly, Secure y SameSite=Lax', async () => {
    const { estado, cuerpo, cookies } = await ingresar('pvega');
    expect(estado).toBe(200);
    expect(cuerpo.datos).toMatchObject({ requiereDobleFactor: false, requiereInscripcion: false });
    const cookie = cookies.find((c) => c.name === NOMBRE_COOKIE_SESION);
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
  });

  it('el nombre de usuario no distingue mayúsculas', async () => {
    expect((await ingresar('PVega')).estado).toBe(200);
  });

  it('responde igual ante un usuario inexistente y una contraseña errónea', async () => {
    const inexistente = await ingresar('nadie', 'cualquier-cosa');
    const erronea = await ingresar('pvega', 'otra-contrasena');
    expect(inexistente.estado).toBe(401);
    expect(erronea.estado).toBe(401);
    expect(inexistente.cuerpo.error).toEqual(erronea.cuerpo.error);
    expect(erronea.cuerpo.error.codigo).toBe('CREDENCIALES_INVALIDAS');
  });

  it('rechaza una cuenta desactivada', async () => {
    await baseDatos.prisma.usuario.update({
      where: { nombreUsuario: 'fyanez' },
      data: { activo: false },
    });
    expect((await ingresar('fyanez')).estado).toBe(401);
    await baseDatos.prisma.usuario.update({
      where: { nombreUsuario: 'fyanez' },
      data: { activo: true },
    });
  });

  it('una persona con rol Usuario (sin funciones, ADR-099) no ingresa aunque la contraseña sea correcta', async () => {
    const { estado, cuerpo } = await ingresar('uvillacis');
    expect(estado).toBe(401);
    expect(cuerpo.error.codigo).toBe('CREDENCIALES_INVALIDAS');
    const cuenta = await baseDatos.prisma.usuario.findUnique({
      where: { nombreUsuario: 'uvillacis' },
    });
    expect(cuenta?.intentosFallidos).toBe(0);
  });

  it('guarda solo el SHA-256 del token de sesión, nunca el token', async () => {
    const { conexion } = await ingresar('gortiz');
    const sesiones = await baseDatos.prisma.sesion.findMany({
      where: { usuario: { nombreUsuario: 'gortiz' } },
    });
    expect(sesiones.length).toBeGreaterThanOrEqual(1);
    for (const sesion of sesiones) {
      expect(sesion.id).toMatch(/^[0-9a-f]{64}$/);
      expect(sesion.id).not.toBe(conexion.cookie);
    }
  });

  it('limita los intentos de ingreso a 10 por minuto desde la misma dirección', async () => {
    const resultados = [];
    for (let i = 0; i < 12; i += 1)
      resultados.push((await ingresar('nadie', `intento-${i}`)).estado);
    expect(resultados.slice(0, 10).every((estado) => estado === 401)).toBe(true);
    expect(resultados.slice(10)).toEqual([429, 429]);
  });
});

describe('sesión (T-204)', () => {
  it('entrega los datos de la persona, sus permisos y el token CSRF', async () => {
    const { conexion } = await ingresar('pvega');
    const respuesta = await peticion('GET', '/autenticacion/sesion', conexion);
    expect(respuesta.estado).toBe(200);
    const sesion = esquemaRespuestaSesion.parse(respuesta.cuerpo.datos);
    expect(sesion.usuario.nombreUsuario).toBe('pvega');
    expect(sesion.rol).toBe('jefatura_auditoria');
    expect(sesion.permisos).toContain('plan.aprobar');
    expect(sesion.permisos).not.toContain('sistema.administrar');
    expect(sesion.organizacion.nombre).toBe('COAC Horizonte Andino Ltda.');
    expect(sesion.tokenCsrf.length).toBeGreaterThan(20);
  });

  it('sin cookie responde 401', async () => {
    const respuesta = await peticion('GET', '/autenticacion/sesion', nuevaConexion());
    expect(respuesta.estado).toBe(401);
    expect(respuesta.cuerpo.error.codigo).toBe('NO_AUTENTICADO');
  });

  it('una cookie falsa responde 401 y se borra', async () => {
    const respuesta = await peticion('GET', '/autenticacion/sesion', {
      cookie: 'token-inventado',
      tokenCsrf: undefined,
    });
    expect(respuesta.estado).toBe(401);
    expect(respuesta.cookies.find((c) => c.name === NOMBRE_COOKIE_SESION)?.value).toBe('');
  });

  it('caduca tras 30 minutos sin actividad (RF-04)', async () => {
    const { conexion } = await ingresar('pvega');
    reloj.avanzarMinutos(20);
    expect((await peticion('GET', '/autenticacion/sesion', conexion)).estado).toBe(200);
    reloj.avanzarMinutos(29);
    expect((await peticion('GET', '/autenticacion/sesion', conexion)).estado).toBe(200);
    reloj.avanzarMinutos(31);
    expect((await peticion('GET', '/autenticacion/sesion', conexion)).estado).toBe(401);
  });

  it('caduca a las 12 horas aunque haya actividad', async () => {
    const { conexion } = await ingresar('pvega');
    // Con actividad cada 20 minutos nunca vence por inactividad; solo la duración máxima la cierra.
    for (let paso = 0; paso < 35; paso += 1) {
      reloj.avanzarMinutos(20);
      expect((await peticion('GET', '/autenticacion/sesion', conexion)).estado).toBe(200);
    }
    reloj.avanzarMinutos(20);
    expect((await peticion('GET', '/autenticacion/sesion', conexion)).estado).toBe(401);
  });

  it('cerrar sesión la invalida en el servidor', async () => {
    const { conexion } = await ingresar('pvega');
    const cookieAnterior = conexion.cookie;
    const salida = await peticion('POST', '/autenticacion/salida', conexion);
    expect(salida.estado).toBe(204);
    expect(
      await baseDatos.prisma.sesion.count({ where: { id: hashDeToken(cookieAnterior ?? '') } }),
    ).toBe(0);
    const reutilizada = await peticion('GET', '/autenticacion/sesion', {
      cookie: cookieAnterior,
      tokenCsrf: undefined,
    });
    expect(reutilizada.estado).toBe(401);
  });

  it('desactivar la cuenta invalida sus sesiones abiertas', async () => {
    const { conexion } = await ingresar('psalazar');
    await baseDatos.prisma.usuario.update({
      where: { nombreUsuario: 'psalazar' },
      data: { activo: false },
    });
    expect((await peticion('GET', '/autenticacion/sesion', conexion)).estado).toBe(401);
    await baseDatos.prisma.usuario.update({
      where: { nombreUsuario: 'psalazar' },
      data: { activo: true },
    });
  });
});

describe('protección CSRF (CA-S.3)', () => {
  it('una petición que cambia datos sin token CSRF responde 403', async () => {
    const { conexion } = await ingresar('pvega');
    const sinToken = await peticion(
      'POST',
      '/autenticacion/reautenticar',
      { cookie: conexion.cookie, tokenCsrf: undefined },
      { contrasena: 'demo' },
    );
    expect(sinToken.estado).toBe(403);
    expect(sinToken.cuerpo.error.codigo).toBe('CSRF_INVALIDO');
  });

  it('un token CSRF de otra sesión responde 403', async () => {
    const { conexion } = await ingresar('pvega');
    const otra = await ingresar('amolina');
    const respuesta = await peticion(
      'POST',
      '/autenticacion/reautenticar',
      { cookie: conexion.cookie, tokenCsrf: otra.conexion.tokenCsrf },
      { contrasena: 'demo' },
    );
    expect(respuesta.estado).toBe(403);
  });

  it('con el token correcto la petición se acepta', async () => {
    const { conexion } = await ingresar('pvega');
    const sesion = await peticion('GET', '/autenticacion/sesion', conexion);
    conexion.tokenCsrf = (sesion.cuerpo.datos as { tokenCsrf: string }).tokenCsrf;
    expect(
      (await peticion('POST', '/autenticacion/reautenticar', conexion, { contrasena: 'demo' }))
        .estado,
    ).toBe(204);
  });

  it('rechaza un origen no permitido, incluso en el ingreso', async () => {
    const respuesta = await peticion(
      'POST',
      '/autenticacion/ingreso',
      nuevaConexion(),
      { nombreUsuario: 'pvega', contrasena: 'demo' },
      { origin: 'https://sitio-malicioso.test' },
    );
    expect(respuesta.estado).toBe(403);
    expect(respuesta.cuerpo.error.codigo).toBe('CSRF_INVALIDO');
  });
});

describe('bloqueo de cuenta (RF-04)', () => {
  it('cinco intentos fallidos bloquean la cuenta 15 minutos y luego se libera', async () => {
    const resultados = [];
    for (let i = 0; i < 5; i += 1) {
      resultados.push((await ingresar('enavarrete', `mala-${i}`)).cuerpo.error.codigo);
      reloj.avanzarSegundos(10);
    }
    expect(resultados).toEqual([
      'CREDENCIALES_INVALIDAS',
      'CREDENCIALES_INVALIDAS',
      'CREDENCIALES_INVALIDAS',
      'CREDENCIALES_INVALIDAS',
      'CUENTA_BLOQUEADA',
    ]);

    // Con la cuenta bloqueada, ni la contraseña correcta entra.
    const bloqueada = await ingresar('enavarrete', 'demo');
    expect(bloqueada.estado).toBe(423);
    expect(bloqueada.cuerpo.error.detalles.bloqueadoHasta).toBeTruthy();

    reloj.avanzarMinutos(16);
    expect((await ingresar('enavarrete', 'demo')).estado).toBe(200);
    const usuario = await baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'enavarrete' },
    });
    expect(usuario).toMatchObject({ intentosFallidos: 0, bloqueadoHasta: null });
  });

  it('registra los fallos y el bloqueo en la bitácora, sin contraseñas', async () => {
    const bloqueos = await baseDatos.prisma.bitacora.findMany({
      where: { accion: 'autenticacion.cuenta_bloqueada' },
    });
    expect(bloqueos.length).toBeGreaterThanOrEqual(1);
    const fallos = await baseDatos.prisma.bitacora.findMany({
      where: { accion: 'autenticacion.ingreso_fallido' },
    });
    expect(fallos.length).toBeGreaterThanOrEqual(5);
    expect(aTexto(fallos)).not.toContain('mala-');
  });
});

describe('doble factor TOTP (T-203)', () => {
  /** Código TOTP vigente para el momento del reloj de la prueba. */
  const codigoTotp = (secreto: string): string =>
    generateSync({ secret: secreto, epoch: Math.floor(reloj.ahora().getTime() / 1000) });

  it('exige activar el doble factor, confirma con la aplicación y entrega 10 códigos de recuperación', async () => {
    await cambiarPoliticaDobleFactor('todos');
    const ingreso = await ingresar('mcastillo');
    expect(ingreso.cuerpo.datos).toMatchObject({
      requiereDobleFactor: true,
      requiereInscripcion: true,
    });

    // Con la sesión parcial no se puede usar el resto de la aplicación.
    const bloqueada = await peticion('GET', '/autenticacion/sesion', ingreso.conexion);
    expect(bloqueada.estado).toBe(401);
    expect(bloqueada.cuerpo.error.codigo).toBe('DOBLE_FACTOR_REQUERIDO');

    const inscripcion = await peticion(
      'POST',
      '/autenticacion/doble-factor/inscribir',
      ingreso.conexion,
    );
    expect(inscripcion.estado).toBe(200);
    const { secreto, uriOtpauth } = inscripcion.cuerpo.datos as {
      secreto: string;
      uriOtpauth: string;
    };
    expect(uriOtpauth).toMatch(/^otpauth:\/\/totp\/SIGAUD:mcastillo\?/);

    // Un código incorrecto no activa nada.
    const mal = await peticion('POST', '/autenticacion/doble-factor/confirmar', ingreso.conexion, {
      codigo: '000000',
    });
    expect(mal.cuerpo.error.codigo).toBe('CODIGO_DOBLE_FACTOR_INVALIDO');

    const cookieParcial = ingreso.conexion.cookie;
    const confirmado = await peticion(
      'POST',
      '/autenticacion/doble-factor/confirmar',
      ingreso.conexion,
      { codigo: codigoTotp(secreto) },
    );
    expect(confirmado.estado).toBe(200);
    const codigos = (confirmado.cuerpo.datos as { codigosRecuperacion: string[] })
      .codigosRecuperacion;
    expect(codigos).toHaveLength(10);
    expect(new Set(codigos).size).toBe(10);
    expect(codigos[0]).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    // La sesión cambió de identificador y ahora es completa.
    expect(ingreso.conexion.cookie).not.toBe(cookieParcial);
    expect((await peticion('GET', '/autenticacion/sesion', ingreso.conexion)).estado).toBe(200);
    expect(
      (
        await peticion('GET', '/autenticacion/sesion', {
          cookie: cookieParcial,
          tokenCsrf: undefined,
        })
      ).estado,
    ).toBe(401);

    // El secreto está cifrado en la base de datos y los códigos de recuperación solo como hash.
    const fila = await baseDatos.prisma.secretoDobleFactor.findFirstOrThrow({
      where: { usuario: { nombreUsuario: 'mcastillo' } },
    });
    expect(Buffer.from(fila.secretoCifrado).toString('utf8')).not.toContain(secreto);
    expect(fila.codigosRecuperacionHash).toHaveLength(10);
    expect(fila.codigosRecuperacionHash.join('')).not.toContain(
      codigos[0]?.replaceAll('-', '') ?? 'x',
    );

    // Guarda lo necesario para los casos siguientes.
    dobleFactorActivado = { secreto, codigos };
  });

  it('en el siguiente ingreso pide el código; rechaza uno incorrecto y no deja reusar uno ya usado', async () => {
    const { secreto } = dobleFactorGuardado();
    reloj.avanzarSegundos(60);
    const ingreso = await ingresar('mcastillo');
    expect(ingreso.cuerpo.datos).toMatchObject({
      requiereDobleFactor: true,
      requiereInscripcion: false,
    });

    const incorrecto = await peticion(
      'POST',
      '/autenticacion/doble-factor/verificar',
      ingreso.conexion,
      { codigo: '123456' },
    );
    expect(incorrecto.cuerpo.error.codigo).toBe('CODIGO_DOBLE_FACTOR_INVALIDO');

    const codigo = codigoTotp(secreto);
    const correcto = await peticion(
      'POST',
      '/autenticacion/doble-factor/verificar',
      ingreso.conexion,
      { codigo },
    );
    expect(correcto.estado).toBe(200);
    expect((await peticion('GET', '/autenticacion/sesion', ingreso.conexion)).estado).toBe(200);

    // El mismo código no sirve dos veces (protección contra reutilización).
    const segundo = await ingresar('mcastillo');
    const reutilizado = await peticion(
      'POST',
      '/autenticacion/doble-factor/verificar',
      segundo.conexion,
      { codigo },
    );
    expect(reutilizado.cuerpo.error.codigo).toBe('CODIGO_DOBLE_FACTOR_INVALIDO');

    // Un código del siguiente paso de 30 segundos sí se acepta.
    reloj.avanzarSegundos(30);
    const siguiente = await peticion(
      'POST',
      '/autenticacion/doble-factor/verificar',
      segundo.conexion,
      { codigo: codigoTotp(secreto) },
    );
    expect(siguiente.estado).toBe(200);
  });

  it('un código de recuperación entra una sola vez', async () => {
    const { codigos } = dobleFactorGuardado();
    reloj.avanzarMinutos(2);
    const primero = await ingresar('mcastillo');
    const usado = await peticion(
      'POST',
      '/autenticacion/doble-factor/verificar',
      primero.conexion,
      { codigo: codigos[0]?.toLowerCase().replaceAll('-', ' ') ?? '' },
    );
    expect(usado.estado).toBe(200);
    expect(usado.cuerpo.datos.codigosRecuperacionRestantes).toBe(9);

    reloj.avanzarMinutos(1);
    const segundo = await ingresar('mcastillo');
    const repetido = await peticion(
      'POST',
      '/autenticacion/doble-factor/verificar',
      segundo.conexion,
      { codigo: codigos[0] ?? '' },
    );
    expect(repetido.cuerpo.error.codigo).toBe('CODIGO_DOBLE_FACTOR_INVALIDO');
  });

  it('cinco códigos incorrectos bloquean la cuenta', async () => {
    reloj.avanzarMinutos(2);
    const ingreso = await ingresar('mcastillo');
    const codigos: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const respuesta = await peticion(
        'POST',
        '/autenticacion/doble-factor/verificar',
        ingreso.conexion,
        { codigo: `00000${i}` },
      );
      codigos.push(respuesta.cuerpo.error.codigo);
    }
    expect(codigos.at(-1)).toBe('CUENTA_BLOQUEADA');
  });

  it('quien activó el doble factor lo sigue necesitando aunque la política sea opcional', async () => {
    reloj.avanzarMinutos(20);
    await cambiarPoliticaDobleFactor('opcional');
    const ingreso = await ingresar('mcastillo');
    expect(ingreso.cuerpo.datos).toMatchObject({ requiereDobleFactor: true });
  });

  it('con la política por defecto lo exige a los roles de auditoría y no al auditado', async () => {
    await baseDatos.prisma.configuracionSistema.delete({ where: { clave: 'autenticacion' } });
    aplicacion.get(ConfiguracionAutenticacionServicio).invalidar();
    expect((await ingresar('rparedes')).cuerpo.datos.requiereDobleFactor).toBe(true);
    expect((await ingresar('crios')).cuerpo.datos.requiereDobleFactor).toBe(false);
    await baseDatos.prisma.configuracionSistema.create({
      data: {
        clave: 'autenticacion',
        valor: {
          cuentasLocales: true,
          ldap: { habilitado: false },
          entra: { habilitado: false },
          politicaDobleFactor: 'opcional',
          inactividadMinutos: 30,
        },
      },
    });
    aplicacion.get(ConfiguracionAutenticacionServicio).invalidar();
  });
});

describe('reautenticación (08 §3)', () => {
  it('confirmar la contraseña correcta renueva la reautenticación; una incorrecta falla', async () => {
    const { conexion } = await ingresar('pvega');
    conexion.tokenCsrf = (
      (await peticion('GET', '/autenticacion/sesion', conexion)).cuerpo.datos as {
        tokenCsrf: string;
      }
    ).tokenCsrf;
    const mala = await peticion('POST', '/autenticacion/reautenticar', conexion, {
      contrasena: 'incorrecta',
    });
    expect(mala.estado).toBe(401);
    reloj.avanzarMinutos(12);
    const buena = await peticion('POST', '/autenticacion/reautenticar', conexion, {
      contrasena: 'demo',
    });
    expect(buena.estado).toBe(204);
    const sesion = await baseDatos.prisma.sesion.findFirstOrThrow({
      where: { usuario: { nombreUsuario: 'pvega' } },
      orderBy: { reautenticadaEn: 'desc' },
    });
    expect(sesion.reautenticadaEn?.getTime()).toBe(reloj.ahora().getTime());
  });
});

describe('recuperación de contraseña (RF-04)', () => {
  async function enlaceDelUltimoCorreo(): Promise<string> {
    const mensaje = await baseDatos.prisma.mensajeSalida.findFirstOrThrow({
      orderBy: { creadoEn: 'desc' },
    });
    const inicio = mensaje.html.indexOf('token=');
    if (inicio < 0) throw new Error('El correo no trae el enlace');
    const resto = mensaje.html.slice(inicio + 'token='.length);
    return resto.slice(0, resto.indexOf('"'));
  }

  it('responde igual exista o no la cuenta y solo envía correo si existe', async () => {
    const antes = await baseDatos.prisma.mensajeSalida.count();
    const inexistente = await peticion(
      'POST',
      '/autenticacion/contrasena/olvido',
      nuevaConexion(),
      { identificador: 'nadie@ninguna.test' },
    );
    const existente = await peticion('POST', '/autenticacion/contrasena/olvido', nuevaConexion(), {
      identificador: 'fyanez',
    });
    expect(inexistente.estado).toBe(202);
    expect(existente.estado).toBe(202);
    expect(inexistente.cuerpo).toEqual(existente.cuerpo);
    expect(await baseDatos.prisma.mensajeSalida.count()).toBe(antes + 1);
    const mensaje = await baseDatos.prisma.mensajeSalida.findFirstOrThrow({
      orderBy: { creadoEn: 'desc' },
    });
    expect(mensaje.destinatarios).toEqual(['fyanez@horizonteandino.test']);
    expect(mensaje.html).toContain(`${ORIGEN_PERMITIDO}/restablecer-contrasena?token=`);
  });

  it('restablece la contraseña con el enlace, cierra las sesiones y el enlace no se reutiliza', async () => {
    const abierta = await ingresar('fyanez');
    const token = await enlaceDelUltimoCorreo();

    const debil = await peticion('POST', '/autenticacion/contrasena/restablecer', nuevaConexion(), {
      token,
      contrasenaNueva: 'Contrasena2026!!',
    });
    expect(debil.estado).toBe(422);
    expect(debil.cuerpo.error.codigo).toBe('CONTRASENA_DEBIL');
    expect(debil.cuerpo.error.detalles.motivos).toContain('COMUN');

    const ok = await peticion('POST', '/autenticacion/contrasena/restablecer', nuevaConexion(), {
      token,
      contrasenaNueva: 'trueno-lila-bicicleta-nube',
    });
    expect(ok.estado).toBe(200);

    // La sesión que estaba abierta se cerró; la contraseña vieja ya no sirve y la nueva sí.
    expect((await peticion('GET', '/autenticacion/sesion', abierta.conexion)).estado).toBe(401);
    reloj.avanzarMinutos(2);
    expect((await ingresar('fyanez', 'demo')).estado).toBe(401);
    expect((await ingresar('fyanez', 'trueno-lila-bicicleta-nube')).estado).toBe(200);

    const reutilizado = await peticion(
      'POST',
      '/autenticacion/contrasena/restablecer',
      nuevaConexion(),
      { token, contrasenaNueva: 'otra-clave-larga-y-segura-77' },
    );
    expect(reutilizado.estado).toBe(422);
    expect(reutilizado.cuerpo.error.codigo).toBe('TOKEN_RECUPERACION_INVALIDO');
  });

  it('el enlace vence a los 30 minutos y un enlace nuevo anula el anterior', async () => {
    reloj.avanzarMinutos(5);
    await peticion('POST', '/autenticacion/contrasena/olvido', nuevaConexion(), {
      identificador: 'gortiz@horizonteandino.test',
    });
    const primero = await enlaceDelUltimoCorreo();
    reloj.avanzarMinutos(1);
    await peticion('POST', '/autenticacion/contrasena/olvido', nuevaConexion(), {
      identificador: 'gortiz',
    });
    const segundo = await enlaceDelUltimoCorreo();
    expect(segundo).not.toBe(primero);

    const anulado = await peticion(
      'POST',
      '/autenticacion/contrasena/restablecer',
      nuevaConexion(),
      { token: primero, contrasenaNueva: 'pizarra-verde-cafetera-92' },
    );
    expect(anulado.cuerpo.error.codigo).toBe('TOKEN_RECUPERACION_INVALIDO');

    reloj.avanzarMinutos(31);
    const vencido = await peticion(
      'POST',
      '/autenticacion/contrasena/restablecer',
      nuevaConexion(),
      { token: segundo, contrasenaNueva: 'pizarra-verde-cafetera-92' },
    );
    expect(vencido.cuerpo.error.codigo).toBe('TOKEN_RECUPERACION_INVALIDO');
  });

  it('no deja contraseñas ni enlaces en la bitácora', async () => {
    const acciones = await baseDatos.prisma.bitacora.findMany({
      where: { accion: { startsWith: 'autenticacion.' } },
    });
    const texto = aTexto(acciones);
    expect(texto).not.toContain('trueno-lila');
    expect(texto).not.toContain('token=');
    expect(acciones.some((a) => a.accion === 'autenticacion.contrasena_restablecida')).toBe(true);
    expect(acciones.some((a) => a.accion === 'autenticacion.doble_factor_activado')).toBe(true);
  });
});

describe('integridad de la bitácora tras todo el flujo', () => {
  it('la cadena de hashes sigue siendo válida', async () => {
    const filas = await baseDatos.prisma.$queryRaw<
      { valida: boolean }[]
    >`SELECT valida FROM bitacora_verificar()`;
    expect(filas[0]?.valida).toBe(true);
  });
});
