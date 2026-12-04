import 'reflect-metadata';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RelojSistema } from '../comun/reloj.js';
import { resolverConfiguracion } from '../configuracion/configuracion.js';
import { crearAplicacion } from '../crear-aplicacion.js';
import {
  NOMBRE_COOKIE_SESION,
  SesionesServicio,
} from '../modulos/autenticacion/sesiones.servicio.js';
import { sembrarDemostracion } from '../prisma/semilla/semilla.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../soporte-pruebas/base-datos.js';

/**
 * Prueba de rendimiento de RNF-03 (T-707): la API responde con p95 < 500 ms con 10 000 hallazgos y 50 usuarios
 * concurrentes, y el dashboard en menos de 2 s. No forma parte de `npm run test` (tarda más de un minuto):
 *
 *   npm run rendimiento -w @sigaud/api
 *
 * Se mide contra la aplicación real, por HTTP, con el reloj del sistema (el límite de 300 peticiones por minuto por
 * sesión se cumple como en producción: cada usuario virtual espera entre petición y petición, como una persona).
 * Cliente y servidor comparten proceso y procesador, así que la cifra es más severa que la de un servidor dedicado.
 */

const HALLAZGOS = Number(process.env.SIGAUD_RENDIMIENTO_HALLAZGOS ?? 10_000);
const USUARIOS_VIRTUALES = Number(process.env.SIGAUD_RENDIMIENTO_USUARIOS ?? 50);
const CONEXIONES_A_LA_BASE = Number(process.env.SIGAUD_RENDIMIENTO_CONEXIONES ?? 10);
const SEGUNDOS_DE_CALENTAMIENTO = 5;
const SEGUNDOS_DE_MEDICION = Number(process.env.SIGAUD_RENDIMIENTO_SEGUNDOS ?? 30);
/**
 * Pausa de cada persona entre una petición y la siguiente (milisegundos): lo que tarda en leer la pantalla, de 1 a 3 s,
 * unas 25 peticiones por segundo entre 50 personas. Es una carga exigente: una persona real navega con más calma.
 */
const PENSAR_MIN_MS = Number(process.env.SIGAUD_RENDIMIENTO_PENSAR_MIN_MS ?? 1000);
const PENSAR_MAX_MS = Number(process.env.SIGAUD_RENDIMIENTO_PENSAR_MAX_MS ?? 3000);

const LIMITE_API_MS = 500;
const LIMITE_DASHBOARD_MS = 2000;

const ESTADOS = [
  'esperando_respuesta',
  'plan_por_aprobar_auditor',
  'plan_devuelto',
  'en_curso',
  'evidencia_por_validar_auditor',
  'completado',
  'riesgo_asumido',
  'desestimado',
];
const RIESGOS = ['alto', 'medio', 'bajo'];

interface Escenario {
  etiqueta: string;
  peso: number;
  /** El dashboard tiene un límite propio (2 s). */
  dashboard?: boolean;
  url: () => string;
}

interface Muestra {
  etiqueta: string;
  ms: number;
  estado: number;
}

let baseDatos: BaseDatosPrueba;
let aplicacion: NestFastifyApplication;
let direccion = '';
let idsDeHallazgos: string[] = [];
const muestras: Muestra[] = [];

const aleatorio = (maximo: number): number => Math.floor(Math.random() * maximo);
const dormir = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

function percentil(valores: number[], p: number): number {
  if (valores.length === 0) return 0;
  const ordenados = [...valores].sort((a, b) => a - b);
  return (
    ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)] ?? 0
  );
}

/** Carga `HALLAZGOS` hallazgos repartidos en informes emitidos, cargos, estados y riesgos. */
async function cargarVolumen(): Promise<void> {
  const prisma = baseDatos.prisma;
  const cargos = await prisma.cargo.findMany({ select: { id: true } });
  const porInforme = 50;
  const informes = Math.ceil(HALLAZGOS / porInforme);
  await prisma.informeAuditoria.createMany({
    data: Array.from({ length: informes }, (_, i) => ({
      codigo: `RND-${String(i)}`,
      asunto: `Informe de carga ${String(i)}`,
      origen: i % 2 === 0 ? 'INF' : 'INT',
      estado: 'emitido',
    })),
  });
  const filasDeInformes = await prisma.informeAuditoria.findMany({
    where: { codigo: { startsWith: 'RND-' } },
    select: { id: true, codigo: true },
  });
  const idPorCodigo = new Map(filasDeInformes.map((fila) => [fila.codigo, fila.id]));
  const lote = 2000;
  for (let desde = 0; desde < HALLAZGOS; desde += lote) {
    const filas = [];
    for (let i = desde; i < Math.min(HALLAZGOS, desde + lote); i++) {
      const numeroDeInforme = Math.floor(i / porInforme);
      const informeId = idPorCodigo.get(`RND-${String(numeroDeInforme)}`);
      const cargoId = cargos[i % cargos.length]?.id;
      if (!informeId || !cargoId) throw new Error('Faltan informes o cargos para la carga');
      filas.push({
        codigo: `HRN-${String(i).padStart(6, '0')}`,
        informeId,
        // El origen del hallazgo debe ser el de su informe (lo exige la base de datos).
        origen: numeroDeInforme % 2 === 0 ? 'INF' : 'INT',
        titulo: `Hallazgo de carga número ${String(i)} con un título de longitud razonable`,
        riesgo: RIESGOS[i % RIESGOS.length] ?? 'medio',
        estado: ESTADOS[i % ESTADOS.length] ?? 'en_curso',
        cargoId,
        nombreLevantadoPor: 'Auditor de carga',
      });
    }
    await prisma.hallazgo.createMany({ data: filas });
  }
  const total = await prisma.hallazgo.count();
  expect(total).toBeGreaterThanOrEqual(HALLAZGOS);
  const muestra = await prisma.hallazgo.findMany({ select: { id: true }, take: 400, skip: 50 });
  idsDeHallazgos = muestra.map((fila) => fila.id);
}

/** Crea la sesión de una persona sin pasar por el ingreso (que admite 10 por minuto por dirección). */
async function sesionDe(nombreUsuario: string): Promise<{ cookie: string; csrf: string }> {
  const usuario = await baseDatos.prisma.usuario.findUniqueOrThrow({ where: { nombreUsuario } });
  const sesion = await aplicacion
    .get(SesionesServicio)
    .crear({ usuarioId: usuario.id, requiereDobleFactor: false });
  return { cookie: `${NOMBRE_COOKIE_SESION}=${sesion.token}`, csrf: sesion.tokenCsrf };
}

const escenariosDelEquipo: Escenario[] = [
  {
    etiqueta: 'lista de hallazgos',
    peso: 5,
    url: () => `/api/v1/hallazgos?pagina=${String(1 + aleatorio(300))}&tamanoPagina=25`,
  },
  {
    etiqueta: 'hallazgos filtrados',
    peso: 3,
    url: () =>
      `/api/v1/hallazgos?estado=${ESTADOS[aleatorio(4)] ?? 'en_curso'}&riesgo=${RIESGOS[aleatorio(3)] ?? 'alto'}&tamanoPagina=25`,
  },
  {
    etiqueta: 'detalle de un hallazgo',
    peso: 3,
    url: () => `/api/v1/hallazgos/${idsDeHallazgos[aleatorio(idsDeHallazgos.length)] ?? ''}`,
  },
  { etiqueta: 'lista de informes', peso: 2, url: () => '/api/v1/informes?tamanoPagina=25' },
  { etiqueta: 'bandeja de pendientes', peso: 2, url: () => '/api/v1/bandeja' },
  { etiqueta: 'dashboard gerencial', peso: 1, dashboard: true, url: () => '/api/v1/tablero' },
];

const escenariosDelAuditado: Escenario[] = [
  {
    etiqueta: 'mis hallazgos',
    peso: 6,
    url: () => `/api/v1/hallazgos?pagina=${String(1 + aleatorio(40))}&tamanoPagina=25`,
  },
  { etiqueta: 'bandeja de pendientes', peso: 2, url: () => '/api/v1/bandeja' },
  { etiqueta: 'panel de mi área', peso: 2, dashboard: true, url: () => '/api/v1/tablero/mi-area' },
];

function elegir(escenarios: Escenario[]): Escenario {
  const total = escenarios.reduce((suma, e) => suma + e.peso, 0);
  let tirada = Math.random() * total;
  for (const escenario of escenarios) {
    tirada -= escenario.peso;
    if (tirada <= 0) return escenario;
  }
  const ultimo = escenarios.at(-1);
  if (!ultimo) throw new Error('No hay escenarios que elegir');
  return ultimo;
}

/** Una persona: pide, espera lo que tarda en leer, y vuelve a pedir hasta la hora de terminar. */
async function usuarioVirtual(
  sesion: { cookie: string; csrf: string },
  escenarios: Escenario[],
  inicioMedicion: number,
  fin: number,
): Promise<void> {
  while (Date.now() < fin) {
    const escenario = elegir(escenarios);
    const t0 = performance.now();
    let estado = 0;
    try {
      const respuesta = await fetch(`${direccion}${escenario.url()}`, {
        headers: { cookie: sesion.cookie, 'x-csrf-token': sesion.csrf, origin: direccion },
      });
      await respuesta.arrayBuffer();
      estado = respuesta.status;
    } catch {
      estado = 0;
    }
    const ms = performance.now() - t0;
    if (Date.now() >= inicioMedicion) muestras.push({ etiqueta: escenario.etiqueta, ms, estado });
    await dormir(PENSAR_MIN_MS + aleatorio(PENSAR_MAX_MS - PENSAR_MIN_MS));
  }
}

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  await sembrarDemostracion(baseDatos.prisma, new Date());
  await cargarVolumen();
  // Las bases de prueba limitan a 4 conexiones (para no agotar PostgreSQL con decenas de suites); un servidor real
  // trae el valor por defecto de Prisma (núcleos × 2 + 1). Aquí se usa un servidor pequeño típico.
  const urlDeLaAplicacion = new URL(baseDatos.url);
  urlDeLaAplicacion.searchParams.set('connection_limit', String(CONEXIONES_A_LA_BASE));
  const configuracion = resolverConfiguracion(
    {
      SIGAUD_URL_BASE_DATOS: urlDeLaAplicacion.toString(),
      SIGAUD_CLAVE_MAESTRA: Buffer.alloc(32, 9).toString('base64'),
      SIGAUD_URL_PUBLICA: 'http://127.0.0.1',
    },
    undefined,
    '/tmp',
  );
  aplicacion = await crearAplicacion(configuracion, pino({ level: 'silent' }), new RelojSistema());
  await aplicacion.init();
  await aplicacion.getHttpAdapter().getInstance().ready();
  await aplicacion.listen(0, '127.0.0.1');
  const dir = aplicacion.getHttpServer().address();
  if (typeof dir !== 'object' || dir === null) throw new Error('No se obtuvo el puerto');
  direccion = `http://127.0.0.1:${String(dir.port)}`;
}, 600_000);

afterAll(async () => {
  // Si la preparación falló, aún no existen: se cierra lo que haya.
  await (aplicacion as NestFastifyApplication | undefined)?.close();
  await (baseDatos as BaseDatosPrueba | undefined)?.eliminar();
});

const SOLO_PERFIL = process.env.SIGAUD_RENDIMIENTO_PERFIL === '1';

/** Tiempo de cada consulta por separado, una persona sola y sin pausas: dice dónde está el costo antes de sumar usuarios. */
describe.runIf(SOLO_PERFIL)('perfil de consultas con una sola persona', () => {
  it('mide cada consulta tres veces seguidas', async () => {
    const equipo = await sesionDe('pvega');
    const area = await sesionDe('crios');
    const casos: [string, { cookie: string; csrf: string }, string][] = [
      ['hallazgos, página 1', equipo, '/api/v1/hallazgos?pagina=1&tamanoPagina=25'],
      ['hallazgos, página 150', equipo, '/api/v1/hallazgos?pagina=150&tamanoPagina=25'],
      ['hallazgos, página 400', equipo, '/api/v1/hallazgos?pagina=400&tamanoPagina=25'],
      [
        'hallazgos filtrados',
        equipo,
        '/api/v1/hallazgos?estado=en_curso&riesgo=alto&tamanoPagina=25',
      ],
      ['detalle de hallazgo', equipo, `/api/v1/hallazgos/${idsDeHallazgos[10] ?? ''}`],
      ['informes', equipo, '/api/v1/informes?tamanoPagina=25'],
      ['bandeja (equipo)', equipo, '/api/v1/bandeja'],
      ['dashboard gerencial', equipo, '/api/v1/tablero'],
      ['mis hallazgos (área)', area, '/api/v1/hallazgos?pagina=1&tamanoPagina=25'],
      ['bandeja (área)', area, '/api/v1/bandeja'],
      ['panel de mi área', area, '/api/v1/tablero/mi-area'],
    ];
    const filas = [];
    for (const [nombre, sesion, url] of casos) {
      const tiempos: number[] = [];
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now();
        const respuesta = await fetch(`${direccion}${url}`, {
          headers: { cookie: sesion.cookie, 'x-csrf-token': sesion.csrf, origin: direccion },
        });
        await respuesta.arrayBuffer();
        tiempos.push(Math.round(performance.now() - t0));
        if (respuesta.status !== 200) tiempos.push(-respuesta.status);
      }
      filas.push({ consulta: nombre, tiempos: tiempos.join(' / ') });
    }
    console.table(filas);
  });
});

describe.skipIf(SOLO_PERFIL)(
  `rendimiento de la API con ${String(HALLAZGOS)} hallazgos y ${String(USUARIOS_VIRTUALES)} usuarios (RNF-03)`,
  () => {
    it(`p95 < ${String(LIMITE_API_MS)} ms en la API y < ${String(LIMITE_DASHBOARD_MS)} ms en el dashboard, sin errores`, async () => {
      // El 20 % son jefatura y auditores, el 10 % gerencia y el 70 % áreas auditadas (la mayoría de quienes ingresan).
      const equipo = ['pvega', 'rparedes'];
      const auditados = ['crios', 'enavarrete', 'gortiz', 'psalazar', 'vchavez', 'fyanez'];
      const participantes: { sesion: { cookie: string; csrf: string }; escenarios: Escenario[] }[] =
        [];
      for (let i = 0; i < USUARIOS_VIRTUALES; i++) {
        const tipo = i % 10;
        if (tipo < 2) {
          participantes.push({
            sesion: await sesionDe(equipo[i % 2] ?? 'pvega'),
            escenarios: escenariosDelEquipo,
          });
        } else if (tipo === 2) {
          participantes.push({
            sesion: await sesionDe('gerencia'),
            escenarios: escenariosDelEquipo,
          });
        } else {
          participantes.push({
            sesion: await sesionDe(auditados[i % auditados.length] ?? 'crios'),
            escenarios: escenariosDelAuditado,
          });
        }
      }

      const inicio = Date.now();
      const inicioMedicion = inicio + SEGUNDOS_DE_CALENTAMIENTO * 1000;
      const fin = inicioMedicion + SEGUNDOS_DE_MEDICION * 1000;
      await Promise.all(
        participantes.map((p) => usuarioVirtual(p.sesion, p.escenarios, inicioMedicion, fin)),
      );

      const etiquetas = [...new Set(muestras.map((m) => m.etiqueta))].sort();
      const dashboards = new Set(
        [...escenariosDelEquipo, ...escenariosDelAuditado]
          .filter((e) => e.dashboard)
          .map((e) => e.etiqueta),
      );
      const filas = etiquetas.map((etiqueta) => {
        const delGrupo = muestras.filter((m) => m.etiqueta === etiqueta);
        const tiempos = delGrupo.map((m) => m.ms);
        return {
          escenario: etiqueta,
          peticiones: delGrupo.length,
          errores: delGrupo.filter((m) => m.estado < 200 || m.estado >= 400).length,
          p50: Math.round(percentil(tiempos, 50)),
          p95: Math.round(percentil(tiempos, 95)),
          p99: Math.round(percentil(tiempos, 99)),
          maximo: Math.round(Math.max(...tiempos)),
        };
      });
      const api = muestras.filter((m) => !dashboards.has(m.etiqueta)).map((m) => m.ms);
      const resumen = {
        hallazgos: HALLAZGOS,
        usuarios: USUARIOS_VIRTUALES,
        segundosMedidos: SEGUNDOS_DE_MEDICION,
        peticiones: muestras.length,
        peticionesPorSegundo: Math.round(muestras.length / SEGUNDOS_DE_MEDICION),
        apiP95Ms: Math.round(percentil(api, 95)),
        limiteApiMs: LIMITE_API_MS,
        limiteDashboardMs: LIMITE_DASHBOARD_MS,
      };
      console.table(filas);
      console.log(JSON.stringify(resumen));

      const carpeta = path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        '../../../../build/rendimiento',
      );
      mkdirSync(carpeta, { recursive: true });
      writeFileSync(path.join(carpeta, 'ultimo.json'), JSON.stringify({ resumen, filas }, null, 2));

      expect(muestras.length).toBeGreaterThan(0);
      for (const fila of filas) {
        expect(fila.errores, `${fila.escenario}: respuestas con error`).toBe(0);
        const limite = dashboards.has(fila.escenario) ? LIMITE_DASHBOARD_MS : LIMITE_API_MS;
        expect(fila.p95, `${fila.escenario}: p95 en ms`).toBeLessThan(limite);
      }
      expect(percentil(api, 95)).toBeLessThan(LIMITE_API_MS);
    }, 300_000);
  },
);
