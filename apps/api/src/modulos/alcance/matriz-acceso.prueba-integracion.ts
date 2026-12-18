import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { CLAVES_ROL_BASE, tienePermiso, type ClaveRolBase } from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leerAccesoDeRuta, type AccesoDeRuta } from '../../comun/permisos.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

/** Usuario de demostración de cada rol base. */
const USUARIO_POR_ROL: Record<ClaveRolBase, string> = {
  auditor: 'amolina',
  jefatura_auditoria: 'pvega',
  auditado: 'crios',
  gerencia: 'gerencia',
  organo_aprobador: 'consejo',
  administrador: 'admin',
  usuario: 'uvillacis',
};

/**
 * Rutas públicas que, dentro del controlador, exigen una sesión (completa o parcial): la
 * guardia las deja pasar porque se usan *antes* de tener una sesión completa (doble factor).
 */
const PUBLICAS_QUE_EXIGEN_SESION = new Set([
  'POST /api/v1/autenticacion/doble-factor/verificar',
  'POST /api/v1/autenticacion/doble-factor/inscribir',
  'POST /api/v1/autenticacion/doble-factor/confirmar',
]);

const METODOS_HTTP: Record<number, 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.PATCH]: 'PATCH',
};

interface RutaDescubierta {
  readonly metodo: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  /** Ruta con parámetros de ejemplo, lista para llamarla. */
  readonly url: string;
  readonly acceso: AccesoDeRuta;
}

/** Claves con las que Nest guarda la ruta y el método HTTP de cada controlador (constantes internas estables). */
const PATH_METADATA = 'path';
const METHOD_METADATA = 'method';

const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
const sesiones = new Map<ClaveRolBase, Conexion>();

/** Recorre los controladores registrados y arma la lista de rutas con el acceso que declaran. */
function descubrirRutas(): RutaDescubierta[] {
  const modulos = entorno.aplicacion.get(ModulesContainer);
  const reflector = new Reflector();
  const rutas: RutaDescubierta[] = [];

  const controladores = [...modulos.values()].flatMap((modulo) => [...modulo.controllers.values()]);
  for (const envoltura of controladores) {
    const clase = envoltura.metatype;
    const instancia = envoltura.instance as object | null;
    if (!clase || !instancia) continue;
    const rutaControlador = Reflect.getMetadata(PATH_METADATA, clase) as string | undefined;
    const prototipo = Object.getPrototypeOf(instancia) as Record<string, unknown>;

    for (const nombre of Object.getOwnPropertyNames(prototipo)) {
      const manejador = prototipo[nombre];
      if (typeof manejador !== 'function' || nombre === 'constructor') continue;
      const metodoHttp = Reflect.getMetadata(METHOD_METADATA, manejador) as number | undefined;
      const rutaMetodo = Reflect.getMetadata(PATH_METADATA, manejador) as string | undefined;
      const metodo = metodoHttp === undefined ? undefined : METODOS_HTTP[metodoHttp];
      if (!metodo) continue;

      const segmentos = [rutaControlador ?? '', rutaMetodo === '/' ? '' : (rutaMetodo ?? '')]
        .join('/')
        .split('/')
        .filter((segmento) => segmento !== '');
      // /salud queda fuera del prefijo de la API (ver crear-aplicacion.ts).
      const prefijo = segmentos[0] === 'salud' ? [] : ['api', 'v1'];
      const url =
        '/' +
        [...prefijo, ...segmentos]
          .map((segmento) => {
            if (segmento === ':anio') return '2026';
            if (segmento.startsWith(':')) return '00000000-0000-4000-8000-000000000000';
            return segmento;
          })
          .join('/');
      rutas.push({
        metodo,
        url,
        acceso: leerAccesoDeRuta(
          reflector,
          manejador as (...argumentos: never[]) => unknown,
          clase as abstract new (...argumentos: never[]) => unknown,
        ),
      });
    }
  }
  return rutas;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  for (const rol of CLAVES_ROL_BASE) {
    // El rol Usuario no ingresa al sistema (ADR-099): su matriz la cubren las pruebas de ingreso.
    if (rol === 'usuario') continue;
    sesiones.set(rol, await entorno.ingresar(USUARIO_POR_ROL[rol]));
  }
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('matriz automática de acceso rol × endpoint (CA-S.1)', () => {
  it('descubre las rutas de la aplicación (la prueba no puede pasar en vacío)', () => {
    const rutas = descubrirRutas();
    expect(rutas.length).toBeGreaterThanOrEqual(17);
    const nombres = rutas.map((ruta) => `${ruta.metodo} ${ruta.url}`);
    for (const esperada of [
      'GET /salud',
      'POST /api/v1/autenticacion/ingreso',
      'GET /api/v1/hallazgos',
      'GET /api/v1/informes',
      'GET /api/v1/planes',
    ]) {
      expect(nombres, esperada).toContain(esperada);
    }
  });

  it('toda ruta declara su acceso: es pública, pide sesión o pide un permiso', () => {
    const sinDeclarar = descubrirRutas()
      .filter(
        ({ acceso }) => !acceso.publico && !acceso.soloAutenticado && acceso.permisos.length === 0,
      )
      .map(({ metodo, url }) => `${metodo} ${url}`);
    expect(sinDeclarar).toEqual([]);
  });

  it('para cada ruta con permisos y cada rol, el resultado coincide con permisos.ts', async () => {
    const incumplimientos: string[] = [];
    for (const ruta of descubrirRutas().filter(({ acceso }) => acceso.permisos.length > 0)) {
      for (const rol of CLAVES_ROL_BASE) {
        if (rol === 'usuario') continue; // sin ingreso (ADR-099)
        const conexion = sesiones.get(rol);
        if (!conexion) throw new Error(`Sin sesión de prueba para ${rol}`);
        const debePasar = ruta.acceso.permisos.every((permiso) => tienePermiso(rol, permiso));
        const { estado, cuerpo } = await entorno.peticion(
          ruta.metodo,
          ruta.url,
          conexion,
          ruta.metodo === 'GET' ? undefined : {},
        );
        const rechazado = estado === 401 || estado === 403;
        if (debePasar && rechazado) {
          incumplimientos.push(`${rol} debía poder ${ruta.metodo} ${ruta.url} y obtuvo ${estado}`);
        }
        if (!debePasar && !(estado === 403 && cuerpo.error.codigo === 'PROHIBIDO')) {
          incumplimientos.push(
            `${rol} no debía poder ${ruta.metodo} ${ruta.url} y obtuvo ${estado}`,
          );
        }
      }
    }
    expect(incumplimientos).toEqual([]);
  });

  it('sin sesión, toda ruta que no es pública responde 401', async () => {
    const incumplimientos: string[] = [];
    for (const ruta of descubrirRutas().filter(({ acceso }) => !acceso.publico)) {
      const { estado } = await entorno.peticion(
        ruta.metodo,
        ruta.url,
        nuevaConexion(),
        ruta.metodo === 'GET' ? undefined : {},
      );
      if (estado !== 401)
        incumplimientos.push(`${ruta.metodo} ${ruta.url} sin sesión obtuvo ${estado}`);
    }
    expect(incumplimientos).toEqual([]);
  });

  it('las rutas públicas no piden sesión, salvo las del doble factor que la completan', async () => {
    const incumplimientos: string[] = [];
    for (const ruta of descubrirRutas().filter(({ acceso }) => acceso.publico)) {
      const { estado } = await entorno.peticion(
        ruta.metodo,
        ruta.url,
        nuevaConexion(),
        ruta.metodo === 'GET' ? undefined : {},
      );
      const exigeSesion = PUBLICAS_QUE_EXIGEN_SESION.has(`${ruta.metodo} ${ruta.url}`);
      if (!exigeSesion && (estado === 401 || estado === 403)) {
        incumplimientos.push(`${ruta.metodo} ${ruta.url} pública obtuvo ${estado}`);
      }
    }
    expect(incumplimientos).toEqual([]);
  });

  it('las rutas que solo piden sesión funcionan para los roles que ingresan', async () => {
    const incumplimientos: string[] = [];
    for (const ruta of descubrirRutas().filter(
      ({ acceso }) => acceso.soloAutenticado && acceso.permisos.length === 0,
    )) {
      for (const rol of CLAVES_ROL_BASE) {
        if (rol === 'usuario') continue; // sin ingreso (ADR-099)
        const conexion = sesiones.get(rol);
        if (!conexion) throw new Error(`Sin sesión de prueba para ${rol}`);
        const { estado } = await entorno.peticion(
          ruta.metodo,
          ruta.url,
          conexion,
          ruta.metodo === 'GET' ? undefined : {},
        );
        if (estado === 401 || estado === 403) {
          incumplimientos.push(`${rol} obtuvo ${estado} en ${ruta.metodo} ${ruta.url}`);
        }
      }
    }
    expect(incumplimientos).toEqual([]);
  });
});

describe('el Administrador no accede al contenido de auditoría (CA-S.6, SoD-2)', () => {
  it.each(['/api/v1/hallazgos', '/api/v1/informes', '/api/v1/planes'])(
    'GET %s responde 403',
    async (url) => {
      const conexion = sesiones.get('administrador');
      if (!conexion) throw new Error('Sin sesión del Administrador');
      const { estado, cuerpo } = await entorno.peticion('GET', url, conexion);
      expect(estado).toBe(403);
      expect(cuerpo.error.codigo).toBe('PROHIBIDO');
    },
  );
});
