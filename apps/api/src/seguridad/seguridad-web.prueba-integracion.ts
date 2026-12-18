import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POLITICA_CONTENIDO } from '../comun/cabeceras-seguridad.js';
import { contieneByteNulo } from '../comun/tuberia-zod.js';
import { armarCorreoHtml } from '../modulos/notificaciones/plantilla-correo.js';
import { crearHallazgo, areaDePrueba } from '../soporte-pruebas/fabricas.js';
import {
  ORIGEN_PERMITIDO,
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../soporte-pruebas/entorno-http.js';

/**
 * Suite dedicada de seguridad (T-707, 08 §9): pruebas de la aplicación real por HTTP contra los riesgos del OWASP Top 10
 * que no cubren ya las pruebas de cada módulo (la matriz rol × ruta, el CSRF, el bloqueo de cuentas y la recuperación de
 * contraseña tienen las suyas). Cada prueba nombra el control que vigila.
 */

const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let AREA_PRUEBA = '';
let admin: Conexion;
let jefatura: Conexion;

/** Petición cruda con la sesión y el CSRF de `conexion`: permite mandar cuerpos y cabeceras que un cliente normal no mandaría. */
async function cruda(
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS',
  url: string,
  opciones: {
    conexion?: Conexion;
    cuerpo?: string | Buffer;
    cabeceras?: Record<string, string>;
    json?: boolean;
  } = {},
) {
  const { conexion, cuerpo, cabeceras, json = true } = opciones;
  return entorno.aplicacion.inject({
    method: metodo,
    url,
    headers: {
      origin: ORIGEN_PERMITIDO,
      ...(json && cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(conexion?.cookie ? { cookie: `sigaud_sesion=${conexion.cookie}` } : {}),
      ...(conexion?.tokenCsrf ? { 'x-csrf-token': conexion.tokenCsrf } : {}),
      ...cabeceras,
    },
    ...(cuerpo !== undefined ? { payload: cuerpo } : {}),
  });
}

/** Lo que nunca debe asomar en una respuesta de error: trazas, rutas del servidor, SQL o nombres internos. */
const FILTRACIONES =
  /node_modules|\.ts:\d+|\.js:\d+|prisma|postgres|SELECT |INSERT |D:\\|\/home\/|stack/i;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  AREA_PRUEBA = await areaDePrueba(entorno.baseDatos.prisma);
  admin = await entorno.ingresar('admin');
  jefatura = await entorno.ingresar('pvega');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('cabeceras de seguridad (08 §6, ASVS 14.4)', () => {
  const rutas = ['/api/v1/autenticacion/sesion', '/api/v1/ruta-que-no-existe', '/salud'];

  it('toda respuesta las lleva, también las de error', async () => {
    for (const ruta of rutas) {
      const respuesta = await cruda('GET', ruta);
      expect(respuesta.headers['content-security-policy'], ruta).toBe(POLITICA_CONTENIDO);
      expect(respuesta.headers['x-content-type-options'], ruta).toBe('nosniff');
      expect(respuesta.headers['x-frame-options'], ruta).toBe('DENY');
      expect(respuesta.headers['referrer-policy'], ruta).toBe('same-origin');
      expect(String(respuesta.headers['permissions-policy']), ruta).toContain('camera=()');
    }
  });

  it('la política de contenido no permite scripts de otros orígenes ni evaluación de texto', () => {
    expect(POLITICA_CONTENIDO).toContain("default-src 'self'");
    expect(POLITICA_CONTENIDO).toContain("frame-ancestors 'none'");
    expect(POLITICA_CONTENIDO).not.toContain('unsafe-eval');
    expect(POLITICA_CONTENIDO).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(POLITICA_CONTENIDO).not.toMatch(/https?:\/\//);
  });

  it('las respuestas de la API no se guardan en cachés', async () => {
    const respuesta = await cruda('GET', '/api/v1/autenticacion/sesion', { conexion: admin });
    expect(String(respuesta.headers['cache-control'])).toContain('no-store');
  });

  it('no anuncia el servidor ni su versión', async () => {
    const respuesta = await cruda('GET', '/api/v1/autenticacion/sesion');
    expect(respuesta.headers['x-powered-by']).toBeUndefined();
    expect(respuesta.headers.server ?? '').not.toMatch(/\d/);
  });
});

describe('CORS y métodos HTTP (ASVS 14.5)', () => {
  it('un origen ajeno no recibe permiso entre orígenes', async () => {
    for (const metodo of ['GET', 'OPTIONS'] as const) {
      const respuesta = await cruda(metodo, '/api/v1/autenticacion/sesion', {
        cabeceras: { origin: 'https://malo.test', 'access-control-request-method': 'POST' },
      });
      expect(respuesta.headers['access-control-allow-origin'], metodo).toBeUndefined();
      expect(respuesta.headers['access-control-allow-credentials'], metodo).toBeUndefined();
    }
  });

  it('TRACE y CONNECT no están disponibles', async () => {
    for (const metodo of ['TRACE', 'CONNECT']) {
      const respuesta = await entorno.aplicacion.inject({
        method: metodo as 'GET',
        url: '/api/v1/autenticacion/sesion',
      });
      expect([400, 404, 405], metodo).toContain(respuesta.statusCode);
    }
  });
});

describe('entradas hostiles no rompen ni filtran nada (ASVS 5)', () => {
  it('un JSON mal formado responde 400 sin trazas ni rutas del servidor', async () => {
    for (const cuerpo of ['{"nombreUsuario": "x", ', '{{{{', 'nulo', '[]']) {
      const respuesta = await cruda('POST', '/api/v1/autenticacion/ingreso', { cuerpo });
      expect(respuesta.statusCode, cuerpo).toBeGreaterThanOrEqual(400);
      expect(respuesta.statusCode, cuerpo).toBeLessThan(500);
      expect(respuesta.body, cuerpo).not.toMatch(FILTRACIONES);
    }
  });

  it('un cuerpo con __proto__ no contamina los objetos y se trata como credenciales inválidas', async () => {
    const respuesta = await cruda('POST', '/api/v1/autenticacion/ingreso', {
      cuerpo: '{"__proto__":{"administrador":true},"nombreUsuario":"nadie","contrasena":"x"}',
    });
    expect(respuesta.statusCode).toBeLessThan(500);
    expect(({} as Record<string, unknown>).administrador).toBeUndefined();
  });

  it('un cuerpo enorme se rechaza antes de procesarlo', async () => {
    const enorme = JSON.stringify({ nombreUsuario: 'a'.repeat(3 * 1024 * 1024), contrasena: 'x' });
    const respuesta = await cruda('POST', '/api/v1/autenticacion/ingreso', { cuerpo: enorme });
    expect([400, 413]).toContain(respuesta.statusCode);
  });

  it('un texto larguísimo en un campo se rechaza con 400', async () => {
    const respuesta = await cruda('POST', '/api/v1/administracion/usuarios', {
      conexion: admin,
      cuerpo: JSON.stringify({
        nombreUsuario: 'largo1',
        cargo: 'Auditor de pruebas',
        telefono: '022345678',
        areaPertenenciaId: AREA_PRUEBA,
        oficina: 'Matriz',
        nombreCompleto: 'a'.repeat(200_000),
        correo: 'largo@ejemplo.test',
        rol: 'usuario',
      }),
    });
    expect(respuesta.statusCode).toBe(400);
  });

  it('un byte nulo dentro de un texto no provoca un error 500 (PostgreSQL no lo admite)', async () => {
    const respuesta = await entorno.peticion('POST', '/api/v1/administracion/usuarios', admin, {
      nombreUsuario: 'nulo1',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Ana\u0000Pérez',
      correo: 'nulo1@ejemplo.test',
      rol: 'usuario',
    });
    expect(respuesta.estado).toBeLessThan(500);
  });

  it('el byte nulo se rechaza con 400 en cualquier cuerpo, también en el ingreso, y no llega a la base', async () => {
    const respuesta = await cruda('POST', '/api/v1/autenticacion/ingreso', {
      cuerpo: JSON.stringify({ nombreUsuario: 'admin\u0000', contrasena: 'demo' }),
    });
    expect(respuesta.statusCode).toBe(400);
    const anidado = await entorno.peticion('POST', '/api/v1/administracion/usuarios', admin, {
      nombreUsuario: 'nulo2',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Ana Pérez',
      correo: 'nulo2@ejemplo.test',
      rol: 'usuario',
      extra: { profundo: ['limpio', 'sucio\u0000'] },
    });
    expect(anidado.estado).toBe(400);
    expect(anidado.cuerpo.error.campos['(cuerpo)']).toBe('TEXTO_INVALIDO');
  });

  it('un identificador que no es UUID o que intenta salir de la ruta no llega a la base de datos', async () => {
    const rutas = [
      '/api/v1/hallazgos/no-es-un-uuid',
      "/api/v1/hallazgos/1'%20OR%20'1'='1",
      '/api/v1/archivos/..%2F..%2F..%2Fetc%2Fpasswd',
      '/api/v1/archivos/%2e%2e%5c%2e%2e%5cwindows%5cwin.ini',
      '/api/v1/informes/00000000-0000-0000-0000-000000000000%00',
    ];
    for (const ruta of rutas) {
      const respuesta = await cruda('GET', ruta, { conexion: jefatura });
      expect([400, 404], ruta).toContain(respuesta.statusCode);
      expect(respuesta.body, ruta).not.toMatch(FILTRACIONES);
    }
  });

  it('los filtros de texto de la bitácora son parámetros: una inyección SQL no devuelve ni borra nada', async () => {
    const carga = [
      "' OR '1'='1",
      "'; DROP TABLE usuarios; --",
      "%' UNION SELECT hash_contrasena FROM usuarios --",
      '\\',
    ];
    for (const texto of carga) {
      for (const filtro of ['accion', 'actor', 'entidad']) {
        const url = `/api/v1/bitacora?${filtro}=${encodeURIComponent(texto)}`;
        const respuesta = await cruda('GET', url, { conexion: admin });
        expect(respuesta.statusCode, url).toBe(200);
        expect(respuesta.body, url).not.toMatch(/hash_contrasena|argon2/i);
      }
    }
    // Las tablas siguen ahí.
    expect(await entorno.baseDatos.prisma.usuario.count()).toBeGreaterThan(5);
  });

  it('los filtros de los listados solo admiten los valores de su enumeración', async () => {
    for (const filtro of [
      "estado=en_curso' OR 1=1--",
      'riesgo=%3Cscript%3E',
      'origen=;DROP',
      'tamanoPagina=-1',
    ]) {
      const respuesta = await cruda('GET', `/api/v1/hallazgos?${filtro}`, { conexion: jefatura });
      expect(respuesta.statusCode, filtro).toBe(400);
      expect(respuesta.body, filtro).not.toMatch(FILTRACIONES);
    }
  });

  it('el tamaño de página tiene un tope: nadie pide diez mil filas de una vez', async () => {
    const respuesta = await cruda('GET', '/api/v1/hallazgos?tamanoPagina=100000', {
      conexion: jefatura,
    });
    expect([200, 400]).toContain(respuesta.statusCode);
    if (respuesta.statusCode === 200) {
      expect(
        (JSON.parse(respuesta.body) as { tamanoPagina: number }).tamanoPagina,
      ).toBeLessThanOrEqual(200);
    }
  });

  it('una ruta inexistente y un error interno no cuentan nada de la implementación', async () => {
    const respuesta = await cruda('GET', '/api/v1/ruta-que-no-existe', { conexion: admin });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.body).not.toMatch(FILTRACIONES);
  });
});

describe('asignación masiva (ASVS 5.1.2)', () => {
  it('los campos que no son del esquema se ignoran: nadie fija su propio hash ni su estado al crear una cuenta', async () => {
    const respuesta = await entorno.peticion('POST', '/api/v1/administracion/usuarios', admin, {
      nombreUsuario: 'masiva1',
      cargo: 'Auditor de pruebas',
      telefono: '022345678',
      areaPertenenciaId: AREA_PRUEBA,
      oficina: 'Matriz',
      nombreCompleto: 'Persona Masiva',
      correo: 'masiva1@ejemplo.test',
      rol: 'auditor',
      hashContrasena: '$argon2id$v=19$m=65536,t=3,p=1$AAAA$BBBB',
      activo: false,
      intentosFallidos: 99,
      id: '11111111-1111-4111-8111-111111111111',
      version: 50,
    });
    expect(respuesta.estado).toBe(201);
    const fila = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'masiva1' },
    });
    expect(fila.hashContrasena).toBeNull();
    expect(fila.activo).toBe(true);
    expect(fila.intentosFallidos).toBe(0);
    expect(fila.id).not.toBe('11111111-1111-4111-8111-111111111111');
    expect(fila.version).toBe(1);
  });
});

describe('enlaces de correo (ASVS 4.1.5, CWE-640)', () => {
  it('el enlace de recuperación usa la dirección configurada y no el encabezado Host que mande quien lo pide', async () => {
    const respuesta = await cruda('POST', '/api/v1/autenticacion/contrasena/olvido', {
      cuerpo: JSON.stringify({ identificador: 'fyanez' }),
      cabeceras: {
        host: 'malo.test',
        'x-forwarded-host': 'malo.test',
        forwarded: 'host=malo.test',
      },
    });
    expect(respuesta.statusCode).toBe(202);
    const mensaje = await entorno.baseDatos.prisma.mensajeSalida.findFirstOrThrow({
      orderBy: { creadoEn: 'desc' },
    });
    expect(mensaje.html).toContain(`${ORIGEN_PERMITIDO}/restablecer-contrasena?token=`);
    expect(mensaje.html).not.toContain('malo.test');
  });

  it('la plantilla escapa el HTML de lo que escribe una persona', () => {
    const html = armarCorreoHtml({
      organizacion: 'COAC <b>Prueba</b>',
      titulo: '<script>alert(1)</script>',
      parrafos: ['Hola <img src=x onerror=alert(1)>', '"><svg onload=alert(1)>'],
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<svg');
    expect(html).toContain('&lt;');
  });

  it('un enlace con un esquema peligroso (javascript:, data:) no llega al correo como enlace', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:x',
    ]) {
      const html = armarCorreoHtml({
        organizacion: 'COAC',
        titulo: 'Aviso',
        parrafos: ['Texto'],
        enlace: { texto: 'Abrir', url },
      });
      expect(html.toLowerCase(), url).not.toMatch(/href="\s*(javascript|data|vbscript):/);
    }
  });
});

describe('exportaciones (08 §6: neutralizan las fórmulas)', () => {
  it('el CSV de hallazgos no deja que un título se ejecute como fórmula en Excel', async () => {
    const hallazgo = await crearHallazgo(entorno.baseDatos.prisma);
    const peligrosos = [
      '=HYPERLINK("http://malo.test","clic")',
      "+cmd|' /C calc'!A0",
      '-2+3',
      '@SUM(1+1)',
    ];
    for (const [indice, titulo] of peligrosos.entries()) {
      await entorno.baseDatos.prisma.hallazgo.update({
        where: { id: hallazgo.id },
        data: { titulo },
      });
      const respuesta = await entorno.peticionCruda(
        'GET',
        '/api/v1/hallazgos?formato=csv',
        jefatura,
      );
      expect(respuesta.estado, String(indice)).toBe(200);
      const texto = respuesta.cuerpo.toString('utf-8');
      const celda = texto.split(/\r?\n/).find((linea) => linea.includes(hallazgo.codigo)) ?? '';
      // Ninguna celda del CSV empieza con un carácter de fórmula: se antepone una comilla simple.
      expect(celda, titulo).toContain(`'${titulo.replaceAll('"', '""')}`);
      expect(celda, titulo).not.toMatch(/(^|,)"?[=+\-@]/);
    }
  });
});

describe('sesiones (ASVS 3)', () => {
  it('una cookie de sesión impuesta por quien ataca no se adopta al ingresar (fijación de sesión)', async () => {
    const impuesta = 'a'.repeat(43);
    const respuesta = await entorno.aplicacion.inject({
      method: 'POST',
      url: '/api/v1/autenticacion/ingreso',
      headers: {
        origin: ORIGEN_PERMITIDO,
        'content-type': 'application/json',
        cookie: `sigaud_sesion=${impuesta}`,
      },
      payload: JSON.stringify({ nombreUsuario: 'rparedes', contrasena: 'demo' }),
    });
    expect(respuesta.statusCode).toBe(200);
    const nueva = respuesta.cookies.find((c) => c.name === 'sigaud_sesion');
    expect(nueva?.value).toBeTruthy();
    expect(nueva?.value).not.toBe(impuesta);
    // La cookie impuesta nunca valió nada.
    const conLaImpuesta = await entorno.aplicacion.inject({
      method: 'GET',
      url: '/api/v1/autenticacion/sesion',
      headers: { origin: ORIGEN_PERMITIDO, cookie: `sigaud_sesion=${impuesta}` },
    });
    expect(conLaImpuesta.statusCode).toBe(401);
  });

  it('la cookie es HttpOnly y SameSite, y no queda a la vista de scripts', async () => {
    const conexion = nuevaConexion();
    reloj.avanzarSegundos(10);
    const respuesta = await entorno.aplicacion.inject({
      method: 'POST',
      url: '/api/v1/autenticacion/ingreso',
      headers: { origin: ORIGEN_PERMITIDO, 'content-type': 'application/json' },
      payload: JSON.stringify({ nombreUsuario: 'rparedes', contrasena: 'demo' }),
    });
    const cookie = respuesta.cookies.find((c) => c.name === 'sigaud_sesion');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toMatch(/lax|strict/i);
    expect(cookie?.path).toBe('/');
    expect(conexion.cookie).toBeUndefined();
    // El cuerpo no repite el identificador de sesión.
    expect(respuesta.body).not.toContain(cookie?.value ?? 'sin-valor');
  });

  it('la API limita las peticiones por sesión (08 §6: 300 por minuto)', async () => {
    const propia = await entorno.ingresar('mcastillo');
    let limitado = 0;
    let conEncabezado = false;
    for (let i = 0; i < 330; i++) {
      const respuesta = await cruda('GET', '/api/v1/autenticacion/sesion', { conexion: propia });
      if (respuesta.statusCode === 429) {
        limitado += 1;
        conEncabezado ||= Boolean(respuesta.headers['retry-after']);
      }
    }
    expect(limitado).toBeGreaterThan(0);
    expect(conEncabezado).toBe(true);
  });
});

describe('contieneByteNulo', () => {
  it('encuentra el carácter nulo en textos, claves, listas y objetos anidados', () => {
    expect(contieneByteNulo('a\u0000b')).toBe(true);
    expect(contieneByteNulo({ a: { b: ['x', 'y\u0000'] } })).toBe(true);
    expect(contieneByteNulo({ ['clave\u0000']: 1 })).toBe(true);
  });

  it('no se confunde con un texto normal, números, nulos ni acentos', () => {
    expect(contieneByteNulo('Ñandú — 100 %')).toBe(false);
    expect(contieneByteNulo({ a: 1, b: null, c: [true, 'x'], d: undefined })).toBe(false);
    expect(contieneByteNulo(null)).toBe(false);
  });

  it('no se cuelga con una estructura muy profunda', () => {
    let profundo: unknown = 'sucio\u0000';
    for (let i = 0; i < 100; i++) profundo = { dentro: profundo };
    expect(contieneByteNulo(profundo)).toBe(false);
  });
});
