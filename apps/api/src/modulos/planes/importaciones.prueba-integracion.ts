import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  RespuestaActividad,
  RespuestaImportacion,
  RespuestaUnidad,
  ResultadoImportacion,
} from '@sigaud/shared';
import {
  RelojPrueba,
  cuerpoMultipart,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const EJEMPLO = readFileSync(
  fileURLToPath(new URL('../../../../../e2e/fixtures/PAAR_ejemplo.xlsx', import.meta.url)),
);
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;

async function subir(
  conexion: Conexion,
  archivo: Buffer | string,
  nombre: string,
  campos: { anio: number; modo?: string },
) {
  const cuerpo = cuerpoMultipart([
    { campo: 'anio', texto: String(campos.anio) },
    { campo: 'modo', texto: campos.modo ?? 'completo' },
    { campo: 'archivo', nombreArchivo: nombre, contenido: archivo },
  ]);
  return entorno.peticionCruda('POST', '/api/v1/importaciones/plan', conexion, cuerpo);
}

const comoJson = (cuerpo: Buffer): { datos: unknown; error: { codigo: string } } =>
  JSON.parse(cuerpo.toString('utf-8')) as { datos: unknown; error: { codigo: string } };

async function previa(
  conexion: Conexion,
  anio: number,
  modo = 'completo',
  archivo: Buffer | string = EJEMPLO,
  nombre = 'PAAR_ejemplo.xlsx',
) {
  const respuesta = await subir(conexion, archivo, nombre, { anio, modo });
  expect(respuesta.estado).toBe(200);
  return comoJson(respuesta.cuerpo).datos as RespuestaImportacion;
}

async function confirmar(
  conexion: Conexion,
  id: string,
  anioDestino: number,
  estrategia = 'agregar',
) {
  return entorno.peticion('POST', `/api/v1/importaciones/${id}/confirmar`, conexion, {
    anioDestino,
    estrategia,
  });
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('importar el PAAR desde Excel (RF-14, CA-01.1)', () => {
  let vista: RespuestaImportacion;

  it('la vista previa del Excel de ejemplo muestra 12 unidades y 15 actividades (4 650 h) y avisa «Según calendario»', async () => {
    vista = await previa(auditor, 2028);
    expect(vista.resumen).toMatchObject({ unidades: 12, actividades: 15, horasTotales: 4650 });
    expect(vista.planExiste).toBe(false);
    expect(vista.filasCronograma).toBe(14);
    const plan = vista.actividades.find((a) => a.nombre.startsWith('Plan de recuperación'));
    expect(plan).toMatchObject({ meses: [], textoPeriodo: 'Según calendario SEPS' });
    expect(
      vista.advertencias.some(
        (a) => a.codigo === 'SIN_MESES' && a.mensaje.includes('Plan de recuperación'),
      ),
    ).toBe(true);
    // Trae los supuestos, el contexto y los objetivos del libro.
    expect(vista.resumen.trae).toMatchObject({ capacidad: true, contexto: true, objetivos: 5 });
    // Subir el archivo no crea el plan todavía.
    expect(await entorno.baseDatos.prisma.planAuditoria.count({ where: { anio: 2028 } })).toBe(0);
  });

  it('al confirmar nace el plan con lo importado y su origen dice de qué archivo vino', async () => {
    const respuesta = await confirmar(auditor, vista.importacionId, 2028);
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cuerpo.datos as ResultadoImportacion).toMatchObject({
      planCreado: true,
      unidadesCreadas: 12,
      actividadesCreadas: 15,
    });
    const plan = (await entorno.peticion('GET', '/api/v1/planes/2028', auditor)).cuerpo.datos as {
      origen: string;
      estado: string;
      objetivos: string[];
      capacidad: {
        personas: number;
        diasLaborables: number;
        porcentajeAdministracion: number;
      } | null;
    };
    expect(plan).toMatchObject({ estado: 'borrador', origen: 'importacion:PAAR_ejemplo.xlsx' });
    expect(plan.objetivos).toHaveLength(5);
    expect(plan.capacidad).toMatchObject({
      personas: 4,
      diasLaborables: 234,
      porcentajeAdministracion: 10,
    });

    const unidades = (await entorno.peticion('GET', '/api/v1/planes/2028/unidades', auditor)).cuerpo
      .datos as RespuestaUnidad[];
    expect(unidades).toHaveLength(12);
    const actividades = (await entorno.peticion('GET', '/api/v1/planes/2028/actividades', auditor))
      .cuerpo.datos as RespuestaActividad[];
    expect(actividades).toHaveLength(15);
    expect(actividades.reduce((suma, a) => suma + a.totalHoras, 0)).toBe(4650);
    const u4 = actividades.find((a) => a.codigoUnidad === 'U4' && a.tipo === 'basada_en_riesgo');
    expect(u4?.meses).toEqual([3, 4, 5]);
    expect(u4?.totalHoras).toBe(600);

    const capacidad = (await entorno.peticion('GET', '/api/v1/planes/2028/capacidad', auditor))
      .cuerpo.datos as {
      calculada: { disponibles: number };
    };
    expect(capacidad.calculada.disponibles).toBe(5668);
    const historial = await entorno.baseDatos.prisma.cambioPlan.findMany({
      where: { accion: 'plan.importado' },
    });
    expect(historial).toHaveLength(1);
  });

  it('la misma vista previa no se confirma dos veces ni la confirma otra persona', async () => {
    const repetida = await confirmar(auditor, vista.importacionId, 2028);
    expect(repetida.estado).toBe(409);
    const nueva = await previa(auditor, 2028, 'actividades');
    const ajena = await confirmar(jefatura, nueva.importacionId, 2028);
    expect(ajena.estado).toBe(404);
  });

  it('en un plan que ya existe se pueden omitir los trabajos repetidos o agregarlos de todos modos', async () => {
    const vistaPrevia = await previa(auditor, 2028, 'actividades');
    expect(vistaPrevia.planExiste).toBe(true);
    expect(vistaPrevia.resumen.repetidas).toBe(15);
    const omitiendo = await confirmar(auditor, vistaPrevia.importacionId, 2028, 'omitir_repetidas');
    expect(omitiendo.cuerpo.datos as ResultadoImportacion).toMatchObject({
      planCreado: false,
      actividadesCreadas: 0,
      actividadesOmitidas: 15,
    });
    const otra = await previa(auditor, 2028, 'actividades');
    const agregando = await confirmar(auditor, otra.importacionId, 2028, 'agregar');
    expect(agregando.cuerpo.datos as ResultadoImportacion).toMatchObject({
      actividadesCreadas: 15,
    });
    const total = (await entorno.peticion('GET', '/api/v1/planes/2028/actividades', auditor)).cuerpo
      .datos as RespuestaActividad[];
    expect(total).toHaveLength(30);
  });

  it('lo que se exporta se puede volver a importar con las mismas cifras', async () => {
    const exportado = await entorno.peticionCruda('GET', '/api/v1/planes/2028/exportar', auditor);
    expect(exportado.estado).toBe(200);
    // El plan 2028 tiene 30 trabajos (15 repetidos): se exporta uno limpio de otro año.
    const limpio = await previa(auditor, 2029, 'completo');
    await confirmar(auditor, limpio.importacionId, 2029);
    const libro = await entorno.peticionCruda('GET', '/api/v1/planes/2029/exportar', auditor);
    const devuelta = await previa(auditor, 2030, 'completo', libro.cuerpo, 'PAAR-2029.xlsx');
    expect(devuelta.resumen).toMatchObject({ unidades: 12, actividades: 15, horasTotales: 4650 });
    expect(devuelta.resumen.trae.objetivos).toBe(5);
    expect(devuelta.actividades.find((a) => a.codigoUnidad === 'U4')?.meses).toEqual([3, 4, 5]);
  });
});

describe('importar: permisos y errores', () => {
  it('solo quien edita borradores importa; sin plan no se pueden importar solo trabajos', async () => {
    expect((await subir(gerencia, EJEMPLO, 'x.xlsx', { anio: 2031 })).estado).toBe(403);
    expect((await subir(nuevaConexion(), EJEMPLO, 'x.xlsx', { anio: 2031 })).estado).toBe(401);
    const sinPlan = await subir(auditor, EJEMPLO, 'x.xlsx', { anio: 2031, modo: 'actividades' });
    expect(sinPlan.estado).toBe(404);
  });

  it('un archivo que no es Excel ni CSV, o vacío, se rechaza con una razón', async () => {
    const texto = await subir(auditor, 'no soy un libro', 'x.xlsx', { anio: 2031 });
    expect(texto.estado).toBe(422);
    expect(comoJson(texto.cuerpo).error.codigo).toBe('ARCHIVO_NO_LEGIBLE');
    const imagen = await subir(auditor, 'GIF89a', 'foto.gif', { anio: 2031 });
    expect(comoJson(imagen.cuerpo).error.codigo).toBe('ARCHIVO_NO_LEGIBLE');
    const sinArchivo = await entorno.peticionCruda(
      'POST',
      '/api/v1/importaciones/plan',
      auditor,
      cuerpoMultipart([{ campo: 'anio', texto: '2031' }]),
    );
    expect(sinArchivo.estado).toBe(400);
  });

  it('no se importa a un plan aprobado', async () => {
    const aprobado = await subir(auditor, EJEMPLO, 'x.xlsx', { anio: 2026 });
    expect(aprobado.estado).toBe(422);
    expect(comoJson(aprobado.cuerpo).error.codigo).toBe('PLAN_BLOQUEADO');
  });

  it('la plantilla CSV trae una columna de horas por integrante y un CSV vacío no se confirma', async () => {
    const plantilla = await entorno.peticionCruda(
      'GET',
      '/api/v1/importaciones/plantillas/actividades.csv',
      auditor,
    );
    expect(plantilla.estado).toBe(200);
    const texto = plantilla.cuerpo.toString('utf-8');
    expect(texto).toContain('Código;Trabajo;Objetivo;Periodo;');
    expect(texto).toMatch(/AI \(h\)/);
    const vista = await previa(auditor, 2028, 'actividades', plantilla.cuerpo, 'plantilla.csv');
    expect(vista.resumen.actividades).toBe(0);
    const vacia = await confirmar(auditor, vista.importacionId, 2028);
    expect(vacia.estado).toBe(422);
    expect(vacia.cuerpo.error.codigo).toBe('IMPORTACION_VACIA');
  });

  it('un CSV de trabajos se importa al plan existente', async () => {
    const csv =
      'Código;Trabajo;Objetivo;Periodo;AI (h);A1 (h)\nU1;Crédito (seguimiento extra);Revisar muestras;Jul–ago;40;20\n';
    const vista = await previa(auditor, 2028, 'actividades', csv, 'trabajos.csv');
    expect(vista.resumen).toMatchObject({ actividades: 1, horasTotales: 60 });
    expect(vista.actividades[0]?.meses).toEqual([7, 8]);
    const hecho = await confirmar(auditor, vista.importacionId, 2028);
    expect(hecho.estado).toBe(200);
    const actividades = (await entorno.peticion('GET', '/api/v1/planes/2028/actividades', auditor))
      .cuerpo.datos as RespuestaActividad[];
    expect(actividades.some((a) => a.nombre === 'Crédito (seguimiento extra)')).toBe(true);
  });
});
