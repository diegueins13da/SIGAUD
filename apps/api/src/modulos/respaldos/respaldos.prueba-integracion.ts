/* eslint-disable security/detect-non-literal-fs-filename -- carpetas temporales de la propia prueba */
import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import type {
  ResultadoVerificacionRespaldo,
  RespuestaConfiguracionRespaldos,
  ResumenRespaldo,
} from '@sigaud/shared';
import { esArchivoCifrado } from '../../comun/cifrado-archivo.js';
import { localizarHerramientaPostgres } from '../../comun/herramientas-postgres.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { RespaldosServicio } from './respaldos.servicio.js';
import { restaurarRespaldo } from './restauracion.js';

const BASE = '/api/v1/administracion';
const FRASE = 'frase de prueba para los respaldos';
const hayHerramientas =
  localizarHerramientaPostgres('pg_dump') !== undefined &&
  localizarHerramientaPostgres('pg_restore') !== undefined;
const URL_ADMINISTRACION =
  process.env.SIGAUD_PRUEBAS_URL_ADMINISTRACION_BD ?? 'postgresql://sigaud@127.0.0.1:5433/postgres';

const reloj = new RelojPrueba(new Date('2027-03-10T08:00:00Z'));
let entorno: EntornoHttp;
let admin: Conexion;
let auditor: Conexion;
let carpeta: string;
let datos: string;

const configuracionBase = (extra: object = {}) => ({
  activo: true,
  hora: '01:00',
  conservarDiarios: 30,
  conservarMensuales: 12,
  carpeta: null as string | null,
  cifrar: false,
  ...extra,
});

/** El reloj de la prueba salta días enteros: la sesión anterior ya venció, así que se ingresa de nuevo. */
async function reingresar(): Promise<void> {
  admin = await entorno.ingresar('admin');
}
async function guardarConfiguracion(cuerpo: object) {
  await reingresar();
  return entorno.peticion('PUT', `${BASE}/configuracion/respaldos`, admin, cuerpo);
}
async function crearManual() {
  await reingresar();
  return entorno.peticion('POST', `${BASE}/respaldos`, admin);
}
function listar(): Promise<ResumenRespaldo[]> {
  return entorno.aplicacion.get(RespaldosServicio).listar();
}

beforeAll(async () => {
  datos = await mkdtemp(path.join(tmpdir(), 'sigaud-prueba-datos-'));
  // La instalación de prueba tiene su archivo de configuración: un respaldo cifrado lo copia junto a la base.
  await writeFile(path.join(datos, 'sigaud.configuracion.json'), '{"claveMaestra":"secreto"}');
  entorno = await iniciarEntornoHttp(reloj, { directorioDatos: datos });
  admin = await entorno.ingresar('admin');
  auditor = await entorno.ingresar('amolina');
  carpeta = await mkdtemp(path.join(tmpdir(), 'sigaud-prueba-respaldos-'));
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
  await rm(carpeta, { recursive: true, force: true });
  await rm(datos, { recursive: true, force: true });
});

describe('respaldos: configuración y permisos', () => {
  it('solo el Administrador los ve y los pide', async () => {
    for (const [metodo, ruta] of [
      ['GET', '/configuracion/respaldos'],
      ['GET', '/respaldos'],
      ['POST', '/respaldos'],
    ] as const) {
      const respuesta = await entorno.peticion(metodo, `${BASE}${ruta}`, auditor);
      expect(respuesta.estado, `${metodo} ${ruta}`).toBe(403);
    }
  });

  it('trae valores por defecto razonables y nunca devuelve la frase', async () => {
    const respuesta = await entorno.peticion('GET', `${BASE}/configuracion/respaldos`, admin);
    expect(respuesta.estado).toBe(200);
    const config = respuesta.cuerpo.datos as RespuestaConfiguracionRespaldos;
    expect(config).toMatchObject({
      activo: true,
      hora: '01:00',
      conservarDiarios: 30,
      conservarMensuales: 12,
      cifrar: false,
      tieneFrase: false,
      carpeta: null,
    });
    expect(config.herramientasDisponibles).toBe(hayHerramientas);
    expect(config.carpetaEfectiva).toBe(path.join(datos, 'respaldos'));
  });

  it('validaciones: hora, carpeta relativa y cifrar sin frase', async () => {
    expect((await guardarConfiguracion(configuracionBase({ hora: '25:00' }))).estado).toBe(400);
    const relativa = await guardarConfiguracion(configuracionBase({ carpeta: 'respaldos' }));
    expect(relativa.estado).toBe(400);
    expect(relativa.cuerpo.error.campos.carpeta).toBeTruthy();
    const sinFrase = await guardarConfiguracion(configuracionBase({ cifrar: true }));
    expect(sinFrase.estado).toBe(422);
    expect(sinFrase.cuerpo.error.codigo).toBe('RESPALDO_SIN_FRASE');
    const corta = await guardarConfiguracion(configuracionBase({ cifrar: true, frase: 'corta' }));
    expect(corta.estado).toBe(400);
  });

  it('guarda la configuración, la deja en la bitácora sin la frase y no la devuelve', async () => {
    const respuesta = await guardarConfiguracion(
      configuracionBase({ carpeta, cifrar: true, frase: FRASE, hora: '02:30' }),
    );
    expect(respuesta.estado).toBe(204);
    const config = (await entorno.peticion('GET', `${BASE}/configuracion/respaldos`, admin)).cuerpo
      .datos as RespuestaConfiguracionRespaldos;
    expect(config).toMatchObject({ hora: '02:30', cifrar: true, tieneFrase: true, carpeta });

    const filas = await entorno.baseDatos.prisma.bitacora.findMany({
      where: { accion: 'respaldos.configuracion_actualizada' },
    });
    expect(filas).toHaveLength(1);
    expect(
      JSON.stringify(filas[0], (_, v: unknown) => (typeof v === 'bigint' ? String(v) : v)),
    ).not.toContain(FRASE);
    const guardado = await entorno.baseDatos.prisma.configuracionSistema.findUnique({
      where: { clave: 'respaldos' },
    });
    expect(JSON.stringify(guardado)).not.toContain(FRASE);
  });
});

describe.runIf(hayHerramientas)('respaldos: crear, verificar y restaurar', () => {
  let respaldo: ResumenRespaldo;

  it('hace un respaldo manual cifrado, con huella y copia de la configuración', async () => {
    const respuesta = await crearManual();
    expect(respuesta.estado).toBe(201);
    respaldo = respuesta.cuerpo.datos as ResumenRespaldo;
    expect(respaldo).toMatchObject({
      estado: 'correcto',
      origen: 'manual',
      cifrado: true,
      incluyeConfiguracion: true,
      eliminado: false,
    });
    expect(respaldo.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(respaldo.tamanoBytes).toBeGreaterThan(1000);
    expect(respaldo.archivo).toMatch(/^sigaud-\d{8}T\d{6}Z\.dump\.cifrado$/);
    expect(respaldo.solicitadoPor).toBeTruthy();

    const ruta = path.join(carpeta, respaldo.archivo ?? '');
    expect(existsSync(ruta)).toBe(true);
    expect(await esArchivoCifrado(ruta)).toBe(true);
    // Un respaldo cifrado no deja a la vista ni los nombres de las tablas.
    expect((await readFile(ruta)).includes(Buffer.from('hallazgos'))).toBe(false);
    expect(existsSync(`${ruta}.parcial`)).toBe(false);
    // La configuración (con la clave maestra) solo se guarda cifrada.
    const copia = `${ruta}.configuracion`;
    expect(existsSync(copia)).toBe(true);
    expect((await readFile(copia)).includes(Buffer.from('secreto'))).toBe(false);

    const bitacora = await entorno.baseDatos.prisma.bitacora.findMany({
      where: { accion: 'respaldo.creado' },
    });
    expect(bitacora).toHaveLength(1);
  });

  it('lo verifica: la huella coincide y pg_restore lo puede leer', async () => {
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/respaldos/${respaldo.id}/verificar`,
      admin,
    );
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cuerpo.datos as ResultadoVerificacionRespaldo).toMatchObject({
      huellaCorrecta: true,
      contenidoLegible: true,
    });
    expect(existsSync(path.join(carpeta, `${respaldo.archivo}.verificacion`))).toBe(false);
  });

  it('se restaura en una base nueva con los datos, sin tocar la que está en uso', async () => {
    const nombreBase = `sigaud_restauracion_${randomBytes(4).toString('hex')}`;
    const ruta = path.join(carpeta, respaldo.archivo ?? '');
    await expect(
      restaurarRespaldo({
        archivo: ruta,
        frase: 'una frase incorrecta',
        urlAdministracion: URL_ADMINISTRACION,
        nombreBase,
      }),
    ).rejects.toThrow();

    const resultado = await restaurarRespaldo({
      archivo: ruta,
      frase: FRASE,
      urlAdministracion: URL_ADMINISTRACION,
      nombreBase,
    });
    const url = new URL(URL_ADMINISTRACION);
    const conexion = (base: string) =>
      new pg.Client({
        host: url.hostname,
        port: Number(url.port),
        user: url.username,
        database: base,
      });
    try {
      const usuariosOriginales = await entorno.baseDatos.prisma.usuario.count();
      expect(resultado.tablas).toBeGreaterThan(10);
      expect(resultado.usuarios).toBe(usuariosOriginales);

      const cliente = conexion(nombreBase);
      await cliente.connect();
      try {
        const filas = await cliente.query(`SELECT 1 FROM usuarios WHERE nombre_usuario = 'admin'`);
        expect(filas.rows).toHaveLength(1);
      } finally {
        await cliente.end();
      }
    } finally {
      const administrador = conexion('postgres');
      await administrador.connect();
      await administrador.query(`DROP DATABASE IF EXISTS "${nombreBase}" WITH (FORCE)`);
      await administrador.end();
    }
  }, 120_000);

  it('si el archivo se altera, la verificación lo delata', async () => {
    const ruta = path.join(carpeta, respaldo.archivo ?? '');
    const original = await readFile(ruta);
    const alterado = Buffer.from(original);
    alterado[alterado.length - 30] = (alterado[alterado.length - 30] ?? 0) ^ 0xff;
    await writeFile(ruta, alterado);
    try {
      const respuesta = await entorno.peticion(
        'POST',
        `${BASE}/respaldos/${respaldo.id}/verificar`,
        admin,
      );
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos as ResultadoVerificacionRespaldo).toMatchObject({
        huellaCorrecta: false,
        contenidoLegible: null,
      });
    } finally {
      await writeFile(ruta, original);
    }
  });

  it('sin cifrar, el archivo es un respaldo estándar y no copia la configuración', async () => {
    reloj.avanzarDias(1);
    expect((await guardarConfiguracion(configuracionBase({ carpeta, cifrar: false }))).estado).toBe(
      204,
    );
    const respuesta = await crearManual();
    expect(respuesta.estado).toBe(201);
    const nuevo = respuesta.cuerpo.datos as ResumenRespaldo;
    expect(nuevo).toMatchObject({ cifrado: false, incluyeConfiguracion: false });
    expect(nuevo.archivo).toMatch(/\.dump$/);
    const inicio = (await readFile(path.join(carpeta, nuevo.archivo ?? ''))).subarray(0, 5);
    expect(inicio.toString('ascii')).toBe('PGDMP');
  });

  it('aplica la retención: con 1 día se borra el archivo viejo pero queda su registro', async () => {
    reloj.avanzarDias(1);
    expect(
      (
        await guardarConfiguracion(
          configuracionBase({ carpeta, conservarDiarios: 1, conservarMensuales: 0 }),
        )
      ).estado,
    ).toBe(204);
    const antes = await listar();
    const nuevo = (await crearManual()).cuerpo.datos as ResumenRespaldo;
    const despues = await listar();
    expect(despues.length).toBe(antes.length + 1);
    const vigentes = despues.filter((r) => r.estado === 'correcto' && !r.eliminado);
    expect(vigentes.map((r) => r.id)).toEqual([nuevo.id]);
    for (const viejo of despues.filter((r) => r.eliminado)) {
      expect(existsSync(path.join(carpeta, viejo.archivo ?? ''))).toBe(false);
      expect(existsSync(path.join(carpeta, `${viejo.archivo}.configuracion`))).toBe(false);
    }
    expect(existsSync(path.join(carpeta, nuevo.archivo ?? ''))).toBe(true);
  });

  it('verificar un respaldo que la retención borró responde que no está disponible', async () => {
    const borrado = (await listar()).find((r) => r.eliminado);
    expect(borrado).toBeDefined();
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/respaldos/${borrado?.id}/verificar`,
      admin,
    );
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('RESPALDO_NO_DISPONIBLE');
  });

  it('el trabajo programado espera la hora, hace el del día y no lo repite', async () => {
    const servicio = entorno.aplicacion.get(RespaldosServicio);
    reloj.avanzarDias(1);
    expect((await guardarConfiguracion(configuracionBase({ carpeta, hora: '01:00' }))).estado).toBe(
      204,
    );
    // Se lleva el reloj a las 00:30 de Ecuador (05:30 UTC) del día en curso.
    const medianoche = new Date(reloj.ahora());
    medianoche.setUTCHours(5, 30, 0, 0);
    reloj.avanzarMinutos((medianoche.getTime() - reloj.ahora().getTime()) / 60_000);
    expect(await servicio.ejecutarSiCorresponde()).toBe(false);

    reloj.avanzarMinutos(40); // 01:10
    expect(await servicio.ejecutarSiCorresponde()).toBe(true);
    const automaticos = (await listar()).filter((r) => r.origen === 'automatico');
    expect(automaticos).toHaveLength(1);
    expect(automaticos[0]).toMatchObject({ estado: 'correcto', solicitadoPor: null });

    reloj.avanzarMinutos(10);
    expect(await servicio.ejecutarSiCorresponde()).toBe(false);
    expect((await listar()).filter((r) => r.origen === 'automatico')).toHaveLength(1);
  });

  it('desactivado, el trabajo programado no hace nada', async () => {
    const servicio = entorno.aplicacion.get(RespaldosServicio);
    reloj.avanzarDias(1);
    reloj.avanzarMinutos(12 * 60);
    expect((await guardarConfiguracion(configuracionBase({ carpeta, activo: false }))).estado).toBe(
      204,
    );
    const antes = (await listar()).length;
    expect(await servicio.ejecutarSiCorresponde()).toBe(false);
    expect((await listar()).length).toBe(antes);
  });

  it('si falla, queda registrado con el motivo y responde RESPALDO_FALLIDO', async () => {
    // La carpeta se valida al guardar; se estropea después para simular un disco que dejó de estar disponible.
    const buena = path.join(carpeta, 'buena');
    expect((await guardarConfiguracion(configuracionBase({ carpeta: buena }))).estado).toBe(204);
    await rm(buena, { recursive: true, force: true });
    await writeFile(buena, 'ahora es un archivo');

    reloj.avanzarMinutos(5);
    const respuesta = await crearManual();
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('RESPALDO_FALLIDO');
    const ultimo = (await listar())[0];
    expect(ultimo).toMatchObject({ estado: 'fallido', archivo: null });
    expect(ultimo?.error).toBeTruthy();
    const fallos = await entorno.baseDatos.prisma.bitacora.count({
      where: { accion: 'respaldo.fallido' },
    });
    expect(fallos).toBe(1);
  });

  it('no deja pasar dos respaldos a la vez', async () => {
    await entorno.baseDatos.prisma.respaldo.create({
      data: { origen: 'manual', estado: 'en_curso', iniciadoEn: reloj.ahora() },
    });
    const respuesta = await crearManual();
    expect(respuesta.estado).toBe(422);
    expect(respuesta.cuerpo.error.codigo).toBe('RESPALDO_EN_CURSO');
  });
});
