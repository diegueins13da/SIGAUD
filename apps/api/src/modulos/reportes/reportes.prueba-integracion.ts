import 'reflect-metadata';
import { Workbook } from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  InformeReportable,
  RespuestaReporteInforme,
  RespuestaReportePaar,
  RespuestaReporteVencidos,
} from '@sigaud/shared';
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

describe('reporte de vencidos y escalamiento (R4)', () => {
  const RUTA_VENCIDOS = `${RUTA}/vencidos`;

  beforeAll(async () => {
    // Un hallazgo del informe emitido, vencido hace 64 días (el 2027-01-05 frente a «hoy», 2027-03-10).
    const [primero] = await prisma().hallazgo.findMany({
      where: { informeId: informeEmitido, riesgo: 'alto' },
    });
    if (!primero) throw new Error('Falta el hallazgo de riesgo alto');
    await prisma().hallazgo.update({
      where: { id: primero.id },
      data: { estado: 'en_curso', fechaCompromiso: new Date('2027-01-05T00:00:00Z') },
    });
  });

  it('exige sesión y el permiso «tablero.ver»: el área auditada no lo tiene', async () => {
    expect((await entorno.peticion('GET', RUTA_VENCIDOS, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', RUTA_VENCIDOS, area)).estado).toBe(403);
    for (const conexion of [auditor, jefatura, gerencia, consejo]) {
      expect((await entorno.peticion('GET', RUTA_VENCIDOS, conexion)).estado).toBe(200);
    }
  });

  it('trae el vencido con su nivel, su responsable y su siguiente acción según la regla de la cooperativa', async () => {
    const respuesta = await entorno.peticion('GET', RUTA_VENCIDOS, gerencia);
    const datos = respuesta.cuerpo.datos as RespuestaReporteVencidos;
    const fila = datos.vencidos.find((candidata) => candidata.informe.startsWith('INT'));
    expect(fila).toMatchObject({ diasVencido: 64, riesgo: 'alto', nivel: 'escalar' });
    // Los destinatarios de la escalada salen de la regla `escalamiento_vencido`.
    expect(fila?.accion).toMatch(/^Escalar el caso a /);
    expect(datos.umbrales).toMatchObject({ escalamientoDias: 30, organoDias: 90 });
    expect(datos.indicadores.vencidos).toBeGreaterThanOrEqual(1);
    expect(datos.conclusiones.join(' ')).toContain('de riesgo alto');
    expect(JSON.stringify(datos).toLowerCase()).not.toContain('satisfaccion');
  });

  it('la regla de escalamiento de la cooperativa cambia el nivel sin tocar el código', async () => {
    await prisma().reglaAlerta.update({
      where: { clave: 'escalamiento_vencido' },
      data: { dias: 120 },
    });
    const datos = (await entorno.peticion('GET', RUTA_VENCIDOS, gerencia)).cuerpo
      .datos as RespuestaReporteVencidos;
    expect(datos.umbrales.escalamientoDias).toBe(120);
    expect(datos.vencidos.find((fila) => fila.informe.startsWith('INT'))?.nivel).toBe('area');
    await prisma().reglaAlerta.update({
      where: { clave: 'escalamiento_vencido' },
      data: { dias: 30 },
    });
  });

  it('Excel y PDF se descargan y dejan huella en la bitácora; un formato inválido se rechaza', async () => {
    const xlsx = await entorno.peticionCruda('GET', `${RUTA_VENCIDOS}?formato=xlsx`, jefatura);
    expect(xlsx.estado).toBe(200);
    expect(xlsx.cuerpo.subarray(0, 2).toString()).toBe('PK');
    const pdf = await entorno.peticionCruda('GET', `${RUTA_VENCIDOS}?formato=pdf`, jefatura);
    expect(pdf.estado).toBe(200);
    expect(pdf.cuerpo.subarray(0, 5).toString()).toBe('%PDF-');
    expect(
      await prisma().bitacora.count({
        where: { accion: 'reporte.exportado', entidad: 'reporte_vencidos' },
      }),
    ).toBe(2);
    expect((await entorno.peticion('GET', `${RUTA_VENCIDOS}?formato=doc`, jefatura)).estado).toBe(
      400,
    );
  });
});

describe('resumen mensual del PAAR (R3)', () => {
  const ruta = (anio: number | string, consulta = '') => `${RUTA}/paar/${String(anio)}${consulta}`;
  let anioDelPlan: number;

  beforeAll(async () => {
    const plan = await prisma().planAuditoria.findFirstOrThrow({
      where: { estado: { in: ['aprobado', 'enviado'] } },
      orderBy: { anio: 'desc' },
    });
    anioDelPlan = plan.anio;
  });

  it('exige sesión y el permiso «plan.ver»: el área auditada y el administrador no lo tienen', async () => {
    expect((await entorno.peticion('GET', ruta(2026), nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', ruta(2026), area)).estado).toBe(403);
    expect((await entorno.peticion('GET', ruta(2026), administrador)).estado).toBe(403);
  });

  it('trae avance contra lo que ya debía estar terminado, trabajos del mes, próximos y solicitudes', async () => {
    const respuesta = await entorno.peticion('GET', ruta(anioDelPlan, '?mes=6'), gerencia);
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
    const datos = respuesta.cuerpo.datos as RespuestaReportePaar;
    expect(datos).toMatchObject({ anio: anioDelPlan, mes: 6 });
    expect(datos.avance.planificadas).toBeGreaterThan(0);
    expect(datos.avance.ejecutadas).toBeLessThanOrEqual(datos.avance.planificadas);
    expect(datos.vigentes).toBeGreaterThan(0);
    // La meta sale de la configuración de indicadores.
    expect(datos.avance.meta).not.toBeNull();
    for (const trabajo of datos.atrasadas) expect(trabajo.mesFin).toBeLessThan(6);
    for (const trabajo of datos.proximas) {
      expect(trabajo.mesInicio).toBeGreaterThan(6);
      expect(trabajo.mesInicio).toBeLessThanOrEqual(8);
    }
  });

  it('un año sin plan responde 404 y un mes fuera de rango se rechaza', async () => {
    expect((await entorno.peticion('GET', ruta(2001), auditor)).estado).toBe(404);
    expect((await entorno.peticion('GET', ruta(anioDelPlan, '?mes=13'), auditor)).estado).toBe(400);
    expect((await entorno.peticion('GET', ruta('abc'), auditor)).estado).toBe(400);
  });

  it('Excel y PDF se descargan y quedan en la bitácora', async () => {
    const xlsx = await entorno.peticionCruda(
      'GET',
      ruta(anioDelPlan, '?formato=xlsx&mes=6'),
      jefatura,
    );
    expect(xlsx.estado).toBe(200);
    expect(String(xlsx.cabeceras['content-disposition'])).toContain(
      `reporte-paar-${String(anioDelPlan)}-06.xlsx`,
    );
    const pdf = await entorno.peticionCruda(
      'GET',
      ruta(anioDelPlan, '?formato=pdf&mes=6'),
      jefatura,
    );
    expect(pdf.estado).toBe(200);
    expect(pdf.cuerpo.subarray(0, 5).toString()).toBe('%PDF-');
    expect(
      await prisma().bitacora.count({
        where: { accion: 'reporte.exportado', entidad: 'reporte_paar' },
      }),
    ).toBe(2);
  });
});
