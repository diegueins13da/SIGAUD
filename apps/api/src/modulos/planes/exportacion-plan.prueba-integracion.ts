import 'reflect-metadata';
import readXlsxFile from 'read-excel-file/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaActividad, RespuestaUnidad } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

type Libro = Awaited<ReturnType<typeof readXlsxFile>>;
type Hoja = Libro[number];

const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
const comoTexto = (valor: unknown): string =>
  typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '';
let jefatura: Conexion;
let auditor: Conexion;
let gerencia: Conexion;
let area: Conexion;

async function libroDe(anio: number, conexion: Conexion = jefatura): Promise<Libro> {
  const respuesta = await entorno.peticionCruda(
    'GET',
    `/api/v1/planes/${String(anio)}/exportar`,
    conexion,
  );
  expect(respuesta.estado).toBe(200);
  expect(String(respuesta.cabeceras['content-type'])).toContain('spreadsheetml');
  expect(String(respuesta.cabeceras['content-disposition'])).toContain(`PAAR-${String(anio)}.xlsx`);
  return readXlsxFile(respuesta.cuerpo);
}

function hojaDe(libro: Libro, nombre: string): Hoja {
  const hoja = libro.find((candidata) => candidata.sheet === nombre);
  if (!hoja) throw new Error(`Falta la hoja ${nombre}`);
  return hoja;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  gerencia = await entorno.ingresar('gerencia');
  area = await entorno.ingresar('crios');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('exportar el PAAR (RF-22)', () => {
  it('el Excel trae las hojas del archivo de ejemplo con la matriz y los trabajos del plan', async () => {
    const libro = await libroDe(2026);
    expect(libro.map((hoja) => hoja.sheet)).toEqual([
      'Portada',
      'Matriz riesgos',
      'Trabajos',
      'Cronograma',
      'Recursos',
      'Carga por persona',
      'Indicadores',
    ]);

    const unidades = (await entorno.peticion('GET', '/api/v1/planes/2026/unidades', jefatura))
      .cuerpo.datos as RespuestaUnidad[];
    const matriz = hojaDe(libro, 'Matriz riesgos').data;
    // La fila 4 (índice 3) es el encabezado; cada unidad ocupa una fila, de mayor a menor puntaje.
    expect(comoTexto(matriz[3]?.[1])).toBe('Código');
    const codigos: string[] = [];
    const puntajes: number[] = [];
    for (let fila = 4; fila < 4 + unidades.length; fila += 1) {
      codigos.push(comoTexto(matriz[fila]?.[1]));
      puntajes.push(Number(matriz[fila]?.[7]));
    }
    expect([...codigos].sort()).toEqual(unidades.map((unidad) => unidad.codigo).sort());
    expect(puntajes).toEqual([...puntajes].sort((a, b) => b - a));

    const actividades = (await entorno.peticion('GET', '/api/v1/planes/2026/actividades', jefatura))
      .cuerpo.datos as RespuestaActividad[];
    const trabajos = hojaDe(libro, 'Trabajos').data;
    const cronograma = hojaDe(libro, 'Cronograma').data;
    // Cada actividad vigente tiene su fila en el cronograma.
    expect(cronograma.length - 4).toBeGreaterThanOrEqual(
      actividades.filter((a) => a.cambioPendiente?.tipo !== 'agregar').length,
    );
    const textoTrabajos = trabajos.map((fila) => comoTexto(fila[1]));
    for (const actividad of actividades.filter((a) => a.cambioPendiente?.tipo !== 'agregar')) {
      expect(textoTrabajos).toContain(actividad.nombre);
    }
  });

  it('el resumen en PDF es un PDF y lo exporta quien puede ver el plan', async () => {
    const respuesta = await entorno.peticionCruda(
      'GET',
      '/api/v1/planes/2026/exportar?formato=pdf',
      gerencia,
    );
    expect(respuesta.estado).toBe(200);
    expect(String(respuesta.cabeceras['content-type'])).toContain('application/pdf');
    expect(respuesta.cuerpo.subarray(0, 4).toString('latin1')).toBe('%PDF');
    expect(String(respuesta.cabeceras['content-disposition'])).toContain('PAAR-2026-resumen.pdf');
  });

  it('deja constancia en la bitácora y rechaza a quien no ve el plan o no ingresó', async () => {
    const antes = await entorno.baseDatos.prisma.bitacora.count({
      where: { accion: 'plan.exportado' },
    });
    await libroDe(2026, auditor);
    expect(
      await entorno.baseDatos.prisma.bitacora.count({ where: { accion: 'plan.exportado' } }),
    ).toBe(antes + 1);
    expect(
      (await entorno.peticionCruda('GET', '/api/v1/planes/2026/exportar', nuevaConexion())).estado,
    ).toBe(401);
    expect((await entorno.peticionCruda('GET', '/api/v1/planes/2026/exportar', area)).estado).toBe(
      403,
    );
    expect(
      (await entorno.peticionCruda('GET', '/api/v1/planes/2040/exportar', jefatura)).estado,
    ).toBe(404);
    expect(
      (await entorno.peticionCruda('GET', '/api/v1/planes/2026/exportar?formato=doc', jefatura))
        .estado,
    ).toBe(400);
  });

  it('una celda que parece fórmula se exporta como texto', async () => {
    const unidades = (await entorno.peticion('GET', '/api/v1/planes/2027/unidades', jefatura))
      .cuerpo.datos as RespuestaUnidad[];
    const primera = unidades[0];
    if (!primera) throw new Error('El plan 2027 no tiene unidades');
    await entorno.baseDatos.prisma.unidadAuditable.updateMany({
      where: { codigo: primera.codigo, plan: { anio: 2027 } },
      data: { duenoProceso: '=HYPERLINK("http://malo.test")' },
    });
    const libro = await libroDe(2027);
    const valores = hojaDe(libro, 'Matriz riesgos').data.map((fila) => comoTexto(fila[3]));
    expect(valores).toContain('\'=HYPERLINK("http://malo.test")');
    expect(valores.some((valor) => valor.startsWith('='))).toBe(false);
  });
});
