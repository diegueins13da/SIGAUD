import 'reflect-metadata';
import { Workbook } from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { InformeReportable, RespuestaReporteInforme } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/reportes';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let consejo: Conexion;
let area: Conexion;
let administrador: Conexion;
let informeEmitido: string;
let informeBorrador: string;
let cargoId: string;

const prisma = () => entorno.baseDatos.prisma;

async function crearHallazgo(informeId: string, titulo: string, riesgo: string) {
  const respuesta = await entorno.peticion('POST', '/api/v1/hallazgos', auditor, {
    informeId,
    titulo,
    condicion: 'Condición',
    criterio: 'Criterio',
    causaRaiz: 'Causa',
    recomendacion: 'Recomendación',
    riesgo,
    cargoId,
    entregable: 'Entregable',
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
}

async function reporte(conexion: Conexion, id: string): Promise<RespuestaReporteInforme> {
  const respuesta = await entorno.peticion('GET', `${RUTA}/informes/${id}`, conexion);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuesta.cuerpo.datos as RespuestaReporteInforme;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  consejo = await entorno.ingresar('consejo');
  area = await entorno.ingresar('crios');
  administrador = await entorno.ingresar('admin');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  cargoId = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;

  const crearInforme = async (asunto: string): Promise<string> => {
    const respuesta = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto,
      origen: 'INT',
    });
    return (respuesta.cuerpo.datos as { id: string }).id;
  };
  informeEmitido = await crearInforme('Informe para probar el reporte');
  await crearHallazgo(informeEmitido, 'Hallazgo alto', 'alto');
  // Un título que una hoja de cálculo ejecutaría como fórmula.
  await crearHallazgo(informeEmitido, '=HYPERLINK("http://malo.example","clic")', 'medio');
  await crearHallazgo(informeEmitido, 'Hallazgo bajo', 'bajo');
  await entorno.peticion('PUT', `/api/v1/informes/${informeEmitido}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  await entorno.peticion('POST', `/api/v1/informes/${informeEmitido}/enviar-revision`, auditor, {});
  const emision = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeEmitido}/emitir`,
    jefatura,
    {},
  );
  expect(emision.estado, JSON.stringify(emision.cuerpo)).toBe(204);
  informeBorrador = await crearInforme('Informe todavía en borrador');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso a los reportes (RF-81)', () => {
  it('exige sesión y el permiso «informe.ver»: el área auditada y el administrador no lo tienen', async () => {
    expect((await entorno.peticion('GET', `${RUTA}/informes`, nuevaConexion())).estado).toBe(401);
    for (const conexion of [area, administrador]) {
      expect((await entorno.peticion('GET', `${RUTA}/informes`, conexion)).estado).toBe(403);
      expect(
        (await entorno.peticion('GET', `${RUTA}/informes/${informeEmitido}`, conexion)).estado,
      ).toBe(403);
    }
    for (const conexion of [auditor, jefatura, gerencia, consejo]) {
      expect((await entorno.peticion('GET', `${RUTA}/informes`, conexion)).estado).toBe(200);
    }
  });

  it('solo lista y reporta informes emitidos: un borrador no existe para el reporte, ni para Auditoría', async () => {
    for (const conexion of [auditor, jefatura, gerencia, consejo]) {
      const lista = (await entorno.peticion('GET', `${RUTA}/informes`, conexion)).cuerpo
        .datos as InformeReportable[];
      expect(lista.map((fila) => fila.id)).toContain(informeEmitido);
      expect(lista.map((fila) => fila.id)).not.toContain(informeBorrador);
      expect(
        (await entorno.peticion('GET', `${RUTA}/informes/${informeBorrador}`, conexion)).estado,
      ).toBe(404);
    }
  });

  it('un identificador inválido se rechaza y uno que no existe da 404', async () => {
    expect((await entorno.peticion('GET', `${RUTA}/informes/no-es-uuid`, auditor)).estado).toBe(
      400,
    );
    expect(
      (
        await entorno.peticion(
          'GET',
          `${RUTA}/informes/00000000-0000-4000-8000-000000000000`,
          auditor,
        )
      ).estado,
    ).toBe(404);
  });

  it('un formato que no existe se rechaza', async () => {
    const respuesta = await entorno.peticion(
      'GET',
      `${RUTA}/informes/${informeEmitido}?formato=doc`,
      auditor,
    );
    expect(respuesta.estado).toBe(400);
  });
});

describe('contenido del reporte por informe', () => {
  it('trae objetivo, periodo, indicadores, conclusiones y recomendaciones del informe', async () => {
    const datos = await reporte(gerencia, informeEmitido);
    expect(datos.informe.id).toBe(informeEmitido);
    expect(datos.organizacion.length).toBeGreaterThan(0);
    expect(datos.objetivo).toContain(datos.informe.codigo);
    expect(datos.periodo.hasta).toBe('2027-03-10');
    expect(datos.indicadores).toMatchObject({ total: 3, abiertos: 3, cerrados: 0, sinPlan: 3 });
    expect(datos.hallazgos).toHaveLength(3);
    expect(datos.porRiesgo.map((fila) => fila.riesgo)).toEqual(['alto', 'medio', 'bajo']);
    const codigoAlto = datos.hallazgos.find((fila) => fila.riesgo === 'alto')?.codigo ?? '';
    expect(datos.conclusiones).toContain(
      `1 hallazgo de riesgo alto sigue abierto (${codigoAlto}).`,
    );
    expect(datos.resumen.length).toBeGreaterThan(0);
    // La meta sale de los indicadores configurados (RF-94), no del código.
    expect(datos.indicadores.cumplimientoDeFechas.meta).toBe(80);
  });

  it('todos los roles con permiso ven lo mismo y nada de la encuesta de satisfacción (Q-05)', async () => {
    const desdeAuditor = await reporte(auditor, informeEmitido);
    const desdeConsejo = await reporte(consejo, informeEmitido);
    expect(desdeConsejo.indicadores).toEqual(desdeAuditor.indicadores);
    const texto = JSON.stringify(desdeAuditor).toLowerCase();
    expect(texto).not.toContain('satisfaccion');
    expect(texto).not.toContain('encuesta');
  });
});

describe('exportación a Excel y PDF', () => {
  it('el Excel es un libro válido con las tres hojas y no ejecuta fórmulas de los datos', async () => {
    const respuesta = await entorno.peticionCruda(
      'GET',
      `${RUTA}/informes/${informeEmitido}?formato=xlsx`,
      gerencia,
    );
    expect(respuesta.estado).toBe(200);
    expect(String(respuesta.cabeceras['content-type'])).toContain('spreadsheetml');
    expect(String(respuesta.cabeceras['content-disposition'])).toMatch(
      /^attachment; filename="reporte-[A-Za-z0-9._-]+\.xlsx"$/,
    );
    expect(respuesta.cabeceras['cache-control']).toBe('private, no-store');
    expect(respuesta.cuerpo.subarray(0, 2).toString()).toBe('PK');

    const libro = new Workbook();
    const { buffer, byteOffset, byteLength } = respuesta.cuerpo;
    await libro.xlsx.load(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer);
    expect(libro.worksheets.map((hoja) => hoja.name)).toEqual(['Resumen', 'Hallazgos', 'Por área']);
    const hoja = libro.getWorksheet('Hallazgos');
    if (!hoja) throw new Error('Falta la hoja Hallazgos');
    expect(hoja.rowCount).toBe(4);
    const titulos: string[] = [];
    hoja.eachRow((fila, numero) => {
      if (numero > 1) {
        const valor = fila.getCell(2).value;
        titulos.push(typeof valor === 'string' ? valor : '');
      }
    });
    // La celda empieza con apóstrofo: se muestra como texto, no como fórmula.
    expect(titulos.some((titulo) => titulo.startsWith("'=HYPERLINK"))).toBe(true);
    expect(titulos.some((titulo) => titulo.startsWith('='))).toBe(false);
  });

  it('el PDF empieza con la firma de PDF y es del tamaño de un documento real', async () => {
    const respuesta = await entorno.peticionCruda(
      'GET',
      `${RUTA}/informes/${informeEmitido}?formato=pdf`,
      jefatura,
    );
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cabeceras['content-type']).toBe('application/pdf');
    expect(respuesta.cuerpo.subarray(0, 5).toString()).toBe('%PDF-');
    expect(respuesta.cuerpo.length).toBeGreaterThan(5_000);
    expect(respuesta.cabeceras['x-content-type-options']).toBe('nosniff');
  });

  it('cada descarga queda en la bitácora con quién la sacó y en qué formato', async () => {
    const filas = await prisma().bitacora.findMany({
      where: { accion: 'reporte.exportado', entidadId: informeEmitido },
      orderBy: { id: 'asc' },
    });
    expect(filas.map((fila) => (fila.despues as { formato: string }).formato)).toEqual([
      'xlsx',
      'pdf',
    ]);
    expect(filas.map((fila) => fila.rolActor)).toEqual(['gerencia', 'jefatura_auditoria']);
  });

  it('negar el acceso no deja huella de descarga: el área auditada no obtiene el archivo', async () => {
    const antes = await prisma().bitacora.count({ where: { accion: 'reporte.exportado' } });
    const respuesta = await entorno.peticionCruda(
      'GET',
      `${RUTA}/informes/${informeEmitido}?formato=pdf`,
      area,
    );
    expect(respuesta.estado).toBe(403);
    const borrador = await entorno.peticionCruda(
      'GET',
      `${RUTA}/informes/${informeBorrador}?formato=xlsx`,
      auditor,
    );
    expect(borrador.estado).toBe(404);
    expect(await prisma().bitacora.count({ where: { accion: 'reporte.exportado' } })).toBe(antes);
  });
});
