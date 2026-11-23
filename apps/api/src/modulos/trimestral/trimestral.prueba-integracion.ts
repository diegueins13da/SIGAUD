import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  esquemaInstantaneaTrimestral,
  type ItemBandeja,
  type RespuestaTrimestral,
  type ResumenTrimestral,
} from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/trimestral';
// 10/11/2026: el 3.er trimestre ya cerró; el 4.º todavía no.
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;
let organo: Conexion;
let gerencia: Conexion;
let auditado: Conexion;
let admin: Conexion;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  organo = await entorno.ingresar('consejo');
  gerencia = await entorno.ingresar('gerencia');
  auditado = await entorno.ingresar('crios');
  admin = await entorno.ingresar('admin');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('informe trimestral (RF-82, F-11)', () => {
  it('solo quien ve el tablero entra a la lista; el área auditada y el Administrador no', async () => {
    expect((await entorno.peticion('GET', BASE, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', BASE, auditado)).estado).toBe(403);
    expect((await entorno.peticion('GET', BASE, admin)).estado).toBe(403);
    expect((await entorno.peticion('GET', BASE, jefatura)).estado).toBe(200);
  });

  it('la Jefatura genera el borrador de un trimestre cerrado, no de uno en curso ni dos veces', async () => {
    const abierto = await entorno.peticion('POST', BASE, jefatura, { periodo: '2026-Q4' });
    expect(abierto.estado).toBe(422);
    expect(abierto.cuerpo.error.codigo).toBe('TRIMESTRAL_NO_DISPONIBLE');
    expect((await entorno.peticion('POST', BASE, gerencia, { periodo: '2026-Q3' })).estado).toBe(
      403,
    );
    expect((await entorno.peticion('POST', BASE, jefatura, { periodo: 'tercero' })).estado).toBe(
      400,
    );
    const creado = await entorno.peticion('POST', BASE, jefatura, { periodo: '2026-Q3' });
    expect(creado.estado).toBe(201);
    expect((await entorno.peticion('POST', BASE, jefatura, { periodo: '2026-Q3' })).estado).toBe(
      409,
    );
  });

  it('el borrador trae las cifras congeladas del plan, los indicadores, los vencidos y los riesgos asumidos', async () => {
    const respuesta = await entorno.peticion('GET', `${BASE}/2026-Q3`, jefatura);
    expect(respuesta.estado).toBe(200);
    const informe = respuesta.cuerpo.datos as RespuestaTrimestral;
    expect(informe).toMatchObject({
      periodo: '2026-Q3',
      estado: 'borrador',
      desde: '2026-07-01',
      hasta: '2026-09-30',
    });
    const instantanea = esquemaInstantaneaTrimestral.parse(informe.instantanea);
    expect(instantanea.plan?.anio).toBe(2026);
    expect(instantanea.plan?.planificadas).toBeGreaterThan(0);
    expect(instantanea.indicadoresDelPlan.length).toBeGreaterThan(0);
    expect(instantanea.vencidos.total).toBeGreaterThanOrEqual(
      instantanea.vencidos.filas.length === 0 ? 0 : 1,
    );
    expect(instantanea.conclusiones.length + instantanea.recomendaciones.length).toBeGreaterThan(0);
    expect(instantanea.organoAprobador.length).toBeGreaterThan(0);
  });

  it('un borrador solo lo ve la Jefatura: ni el órgano, ni la Gerencia, ni la lista', async () => {
    for (const conexion of [organo, gerencia]) {
      expect((await entorno.peticion('GET', `${BASE}/2026-Q3`, conexion)).estado).toBe(404);
      const lista = (await entorno.peticion('GET', BASE, conexion)).cuerpo
        .datos as ResumenTrimestral[];
      expect(lista.some((fila) => fila.periodo === '2026-Q3')).toBe(false);
    }
    const lista = (await entorno.peticion('GET', BASE, jefatura)).cuerpo
      .datos as ResumenTrimestral[];
    expect(lista.some((fila) => fila.periodo === '2026-Q3' && fila.estado === 'borrador')).toBe(
      true,
    );
  });

  it('el borrador es un pendiente de la Jefatura y, una vez enviado, del órgano aprobador', async () => {
    const tipos = async (conexion: Conexion): Promise<string[]> =>
      (
        (await entorno.peticion('GET', '/api/v1/bandeja', conexion)).cuerpo.datos as ItemBandeja[]
      ).map((i) => i.tipo);
    expect(await tipos(jefatura)).toContain('trimestral_por_enviar');
    expect(await tipos(organo)).not.toContain('trimestral_por_conocer');
  });

  it('se puede recalcular un borrador; las cifras quedan congeladas al enviarlo', async () => {
    expect((await entorno.peticion('POST', `${BASE}/2026-Q3/recalcular`, jefatura)).estado).toBe(
      204,
    );
    const correosAntes = await entorno.baseDatos.prisma.mensajeSalida.count();
    expect((await entorno.peticion('POST', `${BASE}/2026-Q3/enviar`, organo)).estado).toBe(403);
    expect((await entorno.peticion('POST', `${BASE}/2026-Q3/enviar`, jefatura)).estado).toBe(204);
    expect((await entorno.peticion('POST', `${BASE}/2026-Q3/enviar`, jefatura)).estado).toBe(409);
    // Recalcular un informe enviado cambiaría lo que el órgano ya recibió.
    expect((await entorno.peticion('POST', `${BASE}/2026-Q3/recalcular`, jefatura)).estado).toBe(
      409,
    );
    expect(await entorno.baseDatos.prisma.mensajeSalida.count()).toBeGreaterThan(correosAntes);
    const enviado = (await entorno.peticion('GET', `${BASE}/2026-Q3`, organo)).cuerpo
      .datos as RespuestaTrimestral;
    expect(enviado).toMatchObject({ estado: 'enviado', enviadoPor: expect.any(String) as string });
    expect((await entorno.peticion('GET', `${BASE}/2026-Q3`, gerencia)).estado).toBe(200);
    const pendientes = (await entorno.peticion('GET', '/api/v1/bandeja', organo)).cuerpo
      .datos as ItemBandeja[];
    expect(pendientes.find((i) => i.tipo === 'trimestral_por_conocer')).toMatchObject({
      referencia: '2026-Q3',
      enlace: '/trimestral/2026-Q3',
    });
  });

  it('el órgano aprobador registra el acta en que lo conoció, una sola vez', async () => {
    expect(
      (
        await entorno.peticion('POST', `${BASE}/2026-Q3/tomar-conocimiento`, jefatura, {
          acta: 'X',
        })
      ).estado,
    ).toBe(403);
    expect(
      (await entorno.peticion('POST', `${BASE}/2026-Q3/tomar-conocimiento`, organo, { acta: '  ' }))
        .estado,
    ).toBe(400);
    expect(
      (
        await entorno.peticion('POST', `${BASE}/2026-Q3/tomar-conocimiento`, organo, {
          acta: 'CV-070-2026',
        })
      ).estado,
    ).toBe(204);
    expect(
      (
        await entorno.peticion('POST', `${BASE}/2026-Q3/tomar-conocimiento`, organo, {
          acta: 'CV-071-2026',
        })
      ).estado,
    ).toBe(409);
    const conocido = (await entorno.peticion('GET', `${BASE}/2026-Q3`, jefatura)).cuerpo
      .datos as RespuestaTrimestral;
    expect(conocido).toMatchObject({ estado: 'conocido', actaOrgano: 'CV-070-2026' });
    const huellas = await entorno.baseDatos.prisma.bitacora.findMany({
      where: { entidad: 'informes_trimestrales' },
      select: { accion: true },
    });
    expect(huellas.map((h) => h.accion)).toEqual(
      expect.arrayContaining([
        'trimestral.generado',
        'trimestral.recalculado',
        'trimestral.enviado',
        'trimestral.conocido',
      ]),
    );
  });

  it('se descarga en PDF y un informe que no existe responde 404', async () => {
    const pdf = await entorno.peticionCruda('GET', `${BASE}/2026-Q3/pdf`, organo);
    expect(pdf.estado).toBe(200);
    expect(pdf.cuerpo.subarray(0, 4).toString('latin1')).toBe('%PDF');
    expect((await entorno.peticion('GET', `${BASE}/2020-Q1`, jefatura)).estado).toBe(404);
  });

  it('el trabajo diario genera solo el informe que falta y no repite el que ya existe', async () => {
    const servicio = entorno.aplicacion.get(
      (await import('./trimestral.servicio.js')).TrimestralServicio,
    );
    // Ya existe el del 3.er trimestre: no hay nada que generar.
    expect(await servicio.generarSiCorresponde()).toBeNull();
    await entorno.baseDatos.prisma.informeTrimestral.deleteMany({ where: { periodo: '2026-Q3' } });
    expect(await servicio.generarSiCorresponde()).toBe('2026-Q3');
    expect(await servicio.generarSiCorresponde()).toBeNull();
  });
});
