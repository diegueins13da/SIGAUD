import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaTablero } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/tablero';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let consejo: Conexion;
let area: Conexion;
let informeId: string;
let cargoId: string;
const hallazgos: { id: string; codigo: string }[] = [];

const prisma = () => entorno.baseDatos.prisma;

async function tablero(conexion: Conexion, consulta = ''): Promise<RespuestaTablero> {
  const respuesta = await entorno.peticion('GET', `${RUTA}${consulta}`, conexion);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuesta.cuerpo.datos as RespuestaTablero;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  consejo = await entorno.ingresar('consejo');
  area = await entorno.ingresar('crios');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  cargoId = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso al dashboard (RF-80)', () => {
  it('exige sesión y el permiso «tablero.ver»: el área auditada no lo tiene', async () => {
    expect((await entorno.peticion('GET', RUTA, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', RUTA, area)).estado).toBe(403);
    for (const conexion of [auditor, jefatura, gerencia, consejo]) {
      expect((await entorno.peticion('GET', RUTA, conexion)).estado).toBe(200);
    }
  });

  it('un origen que no existe se rechaza', async () => {
    const respuesta = await entorno.peticion('GET', `${RUTA}?origen=XYZ`, gerencia);
    expect(respuesta.estado).toBe(400);
  });
});

describe('cifras del dashboard', () => {
  let antes: RespuestaTablero;

  beforeAll(async () => {
    antes = await tablero(gerencia);
    const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Informe para probar el dashboard',
      origen: 'INT',
    });
    informeId = (informe.cuerpo.datos as { id: string }).id;
    for (const [titulo, riesgo] of [
      ['Hallazgo alto', 'alto'],
      ['Hallazgo medio', 'medio'],
      ['Hallazgo bajo', 'bajo'],
    ] as const) {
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
      hallazgos.push(respuesta.cuerpo.datos as { id: string; codigo: string });
    }
    // Un informe sin emitir no cuenta: la Gerencia solo ve lo emitido.
    expect((await tablero(gerencia)).indicadores.abiertos).toBe(antes.indicadores.abiertos);
    await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
      realizadaEl: '2027-03-09',
      numeroActa: 'ACTA-1',
      asistentes: '',
      respuestaEscrita: true,
    });
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
    const emision = await entorno.peticion(
      'POST',
      `/api/v1/informes/${informeId}/emitir`,
      jefatura,
      {},
    );
    expect(emision.estado, JSON.stringify(emision.cuerpo)).toBe(204);
  });

  it('al emitir, los tres hallazgos suman abiertos, sin plan y por riesgo', async () => {
    const despues = await tablero(gerencia);
    expect(despues.indicadores.abiertos).toBe(antes.indicadores.abiertos + 3);
    expect(despues.indicadores.sinPlan).toBe(antes.indicadores.sinPlan + 3);
    const cuenta = (t: RespuestaTablero, riesgo: string) =>
      t.porRiesgo.find((fila) => fila.riesgo === riesgo)?.cantidad ?? 0;
    expect(cuenta(despues, 'alto')).toBe(cuenta(antes, 'alto') + 1);
    expect(cuenta(despues, 'bajo')).toBe(cuenta(antes, 'bajo') + 1);
    expect(despues.porEstado.find((fila) => fila.estado === 'esperando_respuesta')?.cantidad).toBe(
      (antes.porEstado.find((fila) => fila.estado === 'esperando_respuesta')?.cantidad ?? 0) + 3,
    );
    expect(despues.hoy).toBe('2027-03-10');
    // Seis meses, terminando en el de hoy. Las altas llevan la hora real de la base, no la del reloj de la prueba.
    expect(despues.tendencia).toHaveLength(6);
    expect(despues.tendencia.at(-1)?.mes).toBe('2027-03');
  });

  it('el filtro por origen separa lo interno de lo externo', async () => {
    const internos = await tablero(gerencia, '?origen=INT');
    const externos = await tablero(gerencia, '?origen=INF');
    const todos = await tablero(gerencia);
    expect(internos.origen).toBe('INT');
    expect(externos.origen).toBe('INF');
    expect(todos.origen).toBeNull();
    expect(internos.indicadores.abiertos + externos.indicadores.abiertos).toBe(
      todos.indicadores.abiertos,
    );
    expect(internos.indicadores.abiertos).toBeGreaterThanOrEqual(3);
  });

  it('un hallazgo con plan cuyo plazo pasó cuenta como vencido y entra en el tramo de su atraso', async () => {
    const [primero] = hallazgos;
    if (!primero) throw new Error('Faltan hallazgos');
    const sinRespuesta = await tablero(gerencia);
    await entorno.peticion('POST', `/api/v1/hallazgos/${primero.id}/respuesta`, area, {
      postura: 'acepta',
      accion: 'Asignar un revisor',
      ejecutor: 'Contador General',
      fechaPropuesta: '2027-05-01',
    });
    await entorno.peticion('POST', `/api/v1/hallazgos/${primero.id}/plan-accion/aprobar`, auditor);
    const base = await tablero(gerencia);
    // Con el plan aprobado ya no está «sin plan» y corre con plazo.
    expect(base.indicadores.sinPlan).toBe(sinRespuesta.indicadores.sinPlan - 1);
    expect(base.indicadores.abiertos).toBe(sinRespuesta.indicadores.abiertos);
    await prisma().hallazgo.update({
      where: { id: primero.id },
      data: { fechaCompromiso: new Date('2027-01-05T00:00:00Z') },
    });
    const vencido = await tablero(gerencia);
    expect(vencido.indicadores.vencidos).toBe(base.indicadores.vencidos + 1);
    const tramo = (t: RespuestaTablero, nombre: string) =>
      t.antiguedad.find((fila) => fila.tramo === nombre)?.cantidad ?? 0;
    // 5 de enero → 10 de marzo: 64 días de atraso.
    expect(tramo(vencido, '61_90')).toBe(tramo(base, '61_90') + 1);
    expect(vencido.porCargo[0]?.vencidos).toBeGreaterThanOrEqual(1);
    expect(vencido.recomendacionesEnPlazo.total).toBeGreaterThanOrEqual(1);
  });
});

describe('satisfacción del auditado (Q-05)', () => {
  it('no se publica con menos respuestas que el mínimo y sí con el mínimo', async () => {
    await prisma().encuesta.deleteMany({});
    const cargos = await prisma().cargo.findMany({ take: 3, orderBy: { area: 'asc' } });
    const respuestas = [
      { claridad: 5, utilidad: 4, conducta: 5 },
      { claridad: 4, utilidad: 4, conducta: 4 },
      { claridad: 3, utilidad: 5, conducta: 4 },
    ];
    for (const [indice, respuesta] of respuestas.entries()) {
      const cargo = cargos[indice];
      if (!cargo) throw new Error('Faltan cargos');
      await prisma().encuesta.create({
        data: { informeId, cargoId: cargo.id, ...respuesta, respondidaEn: new Date() },
      });
      const parcial = (await tablero(gerencia)).satisfaccion;
      if (indice < 2) {
        expect(parcial).toMatchObject({
          respuestas: indice + 1,
          claridad: null,
          utilidad: null,
          conducta: null,
        });
      } else {
        expect(parcial).toMatchObject({
          respuestas: 3,
          minimoParaPublicar: 3,
          claridad: 4,
          utilidad: 4.3,
          conducta: 4.3,
        });
      }
    }
  });
});
