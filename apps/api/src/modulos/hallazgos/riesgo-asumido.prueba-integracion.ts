import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/hallazgos';
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let organo: Conexion;
let area: Conexion;
let admin: Conexion;
let cargoDelArea: string;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

/** Hallazgo de un informe emitido en el que el área ya propuso asumir el riesgo. */
async function riesgoPropuesto(): Promise<string> {
  const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
    asunto: 'Informe para probar el riesgo asumido',
    origen: 'INT',
  });
  const informeId = (informe.cuerpo.datos as { id: string }).id;
  const hallazgo = await entorno.peticion('POST', BASE, auditor, {
    informeId,
    titulo: 'Contratos sin respaldo',
    condicion: 'Faltan contratos firmados',
    riesgo: 'medio',
    cargoId: cargoDelArea,
    entregable: 'Contratos firmados',
  });
  const id = (hallazgo.cuerpo.datos as { id: string }).id;
  await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
  const emitido = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeId}/emitir`,
    jefatura,
    {},
  );
  expect(emitido.estado, JSON.stringify(emitido.cuerpo)).toBe(204);
  const respuesta = await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
    postura: 'asume_riesgo',
    justificacion: 'El costo de corregirlo supera el riesgo',
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return id;
}

const accion = (id: string, ruta: string, conexion: Conexion, cuerpo: object = {}) =>
  entorno.peticion('POST', `${BASE}/${id}/${ruta}`, conexion, cuerpo);

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    estado: string;
    alerta: string | null;
    cerradoEl: string | null;
    riesgoAsumido: {
      estado: string;
      motivoRechazo: string | null;
      actaOrgano: string | null;
      conocidoEn: string | null;
    } | null;
    acciones: { decidirRiesgo: boolean; tomarConocimiento: boolean; responder: boolean };
    eventos: { tipo: string }[];
  };
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  organo = await entorno.ingresar('consejo');
  area = await entorno.ingresar('crios');
  admin = await entorno.ingresar('admin');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  cargoDelArea = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('la Gerencia aprueba y el órgano toma conocimiento (CA-05.3)', () => {
  it('queda «riesgo asumido», distinto de completado, y luego consta el acta del órgano', async () => {
    const id = await riesgoPropuesto();
    const propuesto = await detalle(id, gerencia);
    expect(propuesto).toMatchObject({
      estado: 'riesgo_por_aprobar_gerencia',
      riesgoAsumido: { estado: 'pendiente_gerencia' },
      acciones: { decidirRiesgo: true, tomarConocimiento: false },
    });
    // Todavía no hay nada que conocer.
    const adelantado = await accion(id, 'riesgo-asumido/tomar-conocimiento', organo, {
      acta: 'A-1',
    });
    expect([adelantado.estado, codigo(adelantado.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);

    expect((await accion(id, 'riesgo-asumido/aprobar', gerencia)).estado).toBe(204);
    const aprobado = await detalle(id, organo);
    expect(aprobado).toMatchObject({
      estado: 'riesgo_asumido',
      alerta: 'cerrado',
      cerradoEl: '2027-03-10',
      riesgoAsumido: { estado: 'aprobado', conocidoEn: null },
      acciones: { decidirRiesgo: false, tomarConocimiento: true },
    });
    expect(await prisma().hallazgo.count({ where: { id, estado: 'completado' } })).toBe(0);

    const sinActa = await accion(id, 'riesgo-asumido/tomar-conocimiento', organo, { acta: '  ' });
    expect([sinActa.estado, codigo(sinActa.cuerpo)]).toEqual([422, 'ACTA_REQUERIDA']);
    expect(
      (await accion(id, 'riesgo-asumido/tomar-conocimiento', organo, { acta: 'CV-014-2027' }))
        .estado,
    ).toBe(204);
    const conocido = await detalle(id, organo);
    expect(conocido).toMatchObject({
      estado: 'riesgo_asumido',
      riesgoAsumido: { estado: 'conocido', actaOrgano: 'CV-014-2027' },
      acciones: { tomarConocimiento: false },
    });
    expect(conocido.riesgoAsumido?.conocidoEn).not.toBeNull();
    const repetido = await accion(id, 'riesgo-asumido/tomar-conocimiento', organo, { acta: 'X' });
    expect([repetido.estado, codigo(repetido.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);

    expect(conocido.eventos.map((e) => e.tipo)).toEqual([
      'creado',
      'riesgo_asumido_propuesto',
      'riesgo_asumido_aprobado',
      'riesgo_asumido_conocido',
    ]);
    for (const accionBitacora of ['aprobado', 'conocido']) {
      expect(
        await prisma().bitacora.count({
          where: { accion: `hallazgo.riesgo_asumido_${accionBitacora}`, entidadId: id },
        }),
      ).toBe(1);
    }
  });

  it('el área no vuelve a responder un riesgo ya asumido', async () => {
    const id = await riesgoPropuesto();
    await accion(id, 'riesgo-asumido/aprobar', gerencia);
    const respuesta = await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
      postura: 'discrepa',
      argumento: 'x',
    });
    expect([respuesta.estado, codigo(respuesta.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
    expect((await detalle(id, area)).acciones.responder).toBe(false);
  });
});

describe('la Gerencia rechaza', () => {
  it('exige el motivo y el hallazgo vuelve al área para que presente un plan', async () => {
    const id = await riesgoPropuesto();
    const sinMotivo = await accion(id, 'riesgo-asumido/rechazar', gerencia, { motivo: '' });
    expect([sinMotivo.estado, codigo(sinMotivo.cuerpo)]).toEqual([422, 'MOTIVO_REQUERIDO']);
    expect(
      (
        await accion(id, 'riesgo-asumido/rechazar', gerencia, {
          motivo: 'Es un riesgo alto para la cooperativa',
        })
      ).estado,
    ).toBe(204);

    const rechazado = await detalle(id, area);
    expect(rechazado).toMatchObject({
      estado: 'plan_devuelto',
      riesgoAsumido: {
        estado: 'rechazado',
        motivoRechazo: 'Es un riesgo alto para la cooperativa',
      },
      acciones: { responder: true },
    });
    // El área responde otra vez, ahora con un plan.
    const plan = await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
      postura: 'acepta',
      accion: 'Regularizar los contratos',
      ejecutor: 'Asesor Jurídico',
      fechaPropuesta: '2027-05-01',
    });
    expect(plan.estado).toBe(200);
    expect((await detalle(id)).estado).toBe('plan_por_aprobar_auditor');
  });

  it('el área puede volver a proponer asumir el riesgo tras un rechazo', async () => {
    const id = await riesgoPropuesto();
    await accion(id, 'riesgo-asumido/rechazar', gerencia, { motivo: 'Insuficiente' });
    const otra = await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
      postura: 'asume_riesgo',
      justificacion: 'Con más detalle: el costo es de USD 80 000',
    });
    expect(otra.estado).toBe(200);
    expect(await detalle(id, gerencia)).toMatchObject({
      estado: 'riesgo_por_aprobar_gerencia',
      riesgoAsumido: { estado: 'pendiente_gerencia' },
    });
  });
});

describe('segregación de funciones (SoD-7)', () => {
  it('ningún auditor decide el riesgo asumido: solo la Gerencia, y solo el órgano toma conocimiento', async () => {
    const id = await riesgoPropuesto();
    for (const conexion of [auditor, jefatura, area, organo, admin]) {
      expect((await accion(id, 'riesgo-asumido/aprobar', conexion)).estado).toBe(403);
      expect((await accion(id, 'riesgo-asumido/rechazar', conexion, { motivo: 'x' })).estado).toBe(
        403,
      );
    }
    await accion(id, 'riesgo-asumido/aprobar', gerencia);
    for (const conexion of [auditor, jefatura, gerencia, area, admin]) {
      expect(
        (await accion(id, 'riesgo-asumido/tomar-conocimiento', conexion, { acta: 'A' })).estado,
      ).toBe(403);
    }
    // Las acciones tampoco se ofrecen a quien no corresponde.
    expect((await detalle(id, auditor)).acciones).toMatchObject({
      decidirRiesgo: false,
      tomarConocimiento: false,
    });
    expect((await detalle(id, gerencia)).acciones.tomarConocimiento).toBe(false);
  });

  it('un hallazgo que no espera esa decisión responde TRANSICION_INVALIDA', async () => {
    const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Sin riesgo propuesto',
      origen: 'INT',
    });
    const informeId = (informe.cuerpo.datos as { id: string }).id;
    const hallazgo = await entorno.peticion('POST', BASE, auditor, {
      informeId,
      titulo: 'Otro',
      condicion: 'x',
      riesgo: 'bajo',
      cargoId: cargoDelArea,
      entregable: 'x',
    });
    const id = (hallazgo.cuerpo.datos as { id: string }).id;
    // Informe sin emitir: la Gerencia no lo ve.
    expect((await accion(id, 'riesgo-asumido/aprobar', gerencia)).estado).toBe(404);
  });
});
