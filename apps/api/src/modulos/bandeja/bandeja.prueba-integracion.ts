import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ItemBandeja, RespuestaBandeja } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const HALLAZGOS = '/api/v1/hallazgos';
const INFORMES = '/api/v1/informes';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let consejo: Conexion;
let area: Conexion;
let admin: Conexion;
let informeId: string;
let codigoInforme: string;
let hallazgoPlan: { id: string; codigo: string };
let hallazgoRiesgo: { id: string; codigo: string };

const prisma = () => entorno.baseDatos.prisma;

async function bandeja(conexion: Conexion): Promise<ItemBandeja[]> {
  const respuesta = await entorno.peticion('GET', '/api/v1/bandeja', conexion);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  const cuerpo = respuesta.cuerpo as unknown as RespuestaBandeja;
  expect(cuerpo.total).toBe(cuerpo.datos.length);
  return cuerpo.datos;
}

/** Los pendientes de un tipo que corresponden al informe o a los hallazgos de esta prueba. */
async function deEsteCaso(conexion: Conexion, tipo: ItemBandeja['tipo']): Promise<ItemBandeja[]> {
  const referencias = [codigoInforme, hallazgoPlan.codigo, hallazgoRiesgo.codigo];
  return (await bandeja(conexion)).filter(
    (item) => item.tipo === tipo && referencias.includes(item.referencia),
  );
}

async function crearHallazgo(titulo: string, cargoId: string) {
  const respuesta = await entorno.peticion('POST', HALLAZGOS, auditor, {
    informeId,
    titulo,
    condicion: 'Condición',
    criterio: 'Criterio',
    causaRaiz: 'Causa',
    recomendacion: 'Recomendación',
    riesgo: 'medio',
    cargoId,
    entregable: 'Entregable',
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return respuesta.cuerpo.datos as { id: string; codigo: string };
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  consejo = await entorno.ingresar('consejo');
  area = await entorno.ingresar('crios');
  admin = await entorno.ingresar('admin');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  const titular = await prisma().titularCargo.findFirstOrThrow({
    where: { usuarioId: usuario.id, hasta: null },
  });
  const informe = await entorno.peticion('POST', INFORMES, auditor, {
    asunto: 'Informe para probar la bandeja',
    origen: 'INT',
  });
  const datos = informe.cuerpo.datos as { id: string; codigo: string };
  informeId = datos.id;
  codigoInforme = datos.codigo;
  hallazgoPlan = await crearHallazgo('Hallazgo con plan', titular.cargoId);
  hallazgoRiesgo = await crearHallazgo('Hallazgo con riesgo asumido', titular.cargoId);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('bandeja «Por aprobar» (RF-72)', () => {
  it('exige sesión y a quien no tiene tareas le devuelve la lista vacía', async () => {
    const sinSesion = await entorno.peticion('GET', '/api/v1/bandeja', nuevaConexion());
    expect(sinSesion.estado).toBe(401);
    expect(await bandeja(admin)).toEqual([]);
  });

  it('un informe con hallazgos y sin reunión de cierre le recuerda su reunión al auditor dueño', async () => {
    const propios = await deEsteCaso(auditor, 'reunion_cierre_pendiente');
    expect(propios).toMatchObject([
      { referencia: codigoInforme, enlace: `/informes/${informeId}` },
    ]);
    expect(await deEsteCaso(jefatura, 'reunion_cierre_pendiente')).toEqual([]);
  });

  it('enviado a revisión, el informe llega a la Jefatura y sale de la bandeja del auditor', async () => {
    await entorno.peticion('PUT', `${INFORMES}/${informeId}/reunion-cierre`, auditor, {
      realizadaEl: '2027-03-09',
      numeroActa: 'ACTA-1',
      asistentes: '',
      respuestaEscrita: true,
    });
    expect(await deEsteCaso(auditor, 'reunion_cierre_pendiente')).toEqual([]);
    const envio = await entorno.peticion(
      'POST',
      `${INFORMES}/${informeId}/enviar-revision`,
      auditor,
      {},
    );
    expect(envio.estado, JSON.stringify(envio.cuerpo)).toBe(204);
    expect(await deEsteCaso(jefatura, 'informe_por_emitir')).toHaveLength(1);
    expect(await deEsteCaso(auditor, 'informe_por_emitir')).toEqual([]);
  });

  it('al emitir, el área ve qué responder y la encuesta; Gerencia y el órgano, el acuse', async () => {
    const emision = await entorno.peticion('POST', `${INFORMES}/${informeId}/emitir`, jefatura, {});
    expect(emision.estado, JSON.stringify(emision.cuerpo)).toBe(204);
    expect(await deEsteCaso(jefatura, 'informe_por_emitir')).toEqual([]);

    expect(
      (await deEsteCaso(area, 'hallazgo_por_responder')).map((i) => i.referencia).sort(),
    ).toEqual([hallazgoPlan.codigo, hallazgoRiesgo.codigo].sort());
    expect(await deEsteCaso(area, 'encuesta_pendiente')).toMatchObject([
      { enlace: `/informes/${informeId}/encuesta` },
    ]);
    expect(await deEsteCaso(gerencia, 'acuse_pendiente')).toHaveLength(1);
    expect(await deEsteCaso(consejo, 'acuse_pendiente')).toHaveLength(1);
    // Lo del área no aparece en la bandeja de quienes no la integran.
    expect(await deEsteCaso(auditor, 'hallazgo_por_responder')).toEqual([]);
  });

  it('el acuse sale de la bandeja de quien lo da, no de la del otro destinatario', async () => {
    const acuse = await entorno.peticion('POST', `${INFORMES}/${informeId}/acuse`, gerencia, {});
    expect(acuse.estado, JSON.stringify(acuse.cuerpo)).toBe(204);
    expect(await deEsteCaso(gerencia, 'acuse_pendiente')).toEqual([]);
    expect(await deEsteCaso(consejo, 'acuse_pendiente')).toHaveLength(1);
  });

  it('la respuesta del área pasa el plan al auditor dueño y el riesgo a la Gerencia', async () => {
    await entorno.peticion('POST', `${HALLAZGOS}/${hallazgoPlan.id}/respuesta`, area, {
      postura: 'acepta',
      accion: 'Asignar un revisor',
      ejecutor: 'Contador General',
      fechaPropuesta: '2027-05-01',
    });
    await entorno.peticion('POST', `${HALLAZGOS}/${hallazgoRiesgo.id}/respuesta`, area, {
      postura: 'asume_riesgo',
      justificacion: 'El costo de corregirlo supera el riesgo',
    });
    expect(await deEsteCaso(area, 'hallazgo_por_responder')).toEqual([]);
    expect(await deEsteCaso(auditor, 'plan_por_aprobar')).toMatchObject([
      { referencia: hallazgoPlan.codigo, enlace: `/hallazgos/${hallazgoPlan.id}` },
    ]);
    expect(await deEsteCaso(gerencia, 'riesgo_por_aprobar')).toMatchObject([
      { referencia: hallazgoRiesgo.codigo },
    ]);
    // La Jefatura no es la dueña de estos hallazgos: no le llegan los del auditor.
    expect(await deEsteCaso(jefatura, 'plan_por_aprobar')).toEqual([]);
  });

  it('el riesgo aprobado por la Gerencia queda pendiente de conocimiento del órgano aprobador', async () => {
    const aprobado = await entorno.peticion(
      'POST',
      `${HALLAZGOS}/${hallazgoRiesgo.id}/riesgo-asumido/aprobar`,
      gerencia,
      {},
    );
    expect(aprobado.estado, JSON.stringify(aprobado.cuerpo)).toBe(204);
    expect(await deEsteCaso(gerencia, 'riesgo_por_aprobar')).toEqual([]);
    expect(await deEsteCaso(consejo, 'riesgo_por_conocer')).toHaveLength(1);
    const conocido = await entorno.peticion(
      'POST',
      `${HALLAZGOS}/${hallazgoRiesgo.id}/riesgo-asumido/tomar-conocimiento`,
      consejo,
      { acta: 'ACTA-OV-12' },
    );
    expect(conocido.estado, JSON.stringify(conocido.cuerpo)).toBe(204);
    expect(await deEsteCaso(consejo, 'riesgo_por_conocer')).toEqual([]);
  });

  it('una reprogramación de 1.er nivel aparece en la bandeja del auditor dueño con su fecha y urgencia', async () => {
    await entorno.peticion('POST', `${HALLAZGOS}/${hallazgoPlan.id}/plan-accion/aprobar`, auditor);
    expect(await deEsteCaso(auditor, 'plan_por_aprobar')).toEqual([]);
    const solicitud = await entorno.peticion(
      'POST',
      `${HALLAZGOS}/${hallazgoPlan.id}/reprogramaciones`,
      area,
      { fechaNueva: '2027-05-08', motivo: 'Cambió el proveedor' },
    );
    expect(solicitud.estado, JSON.stringify(solicitud.cuerpo)).toBe(200);
    const [pendiente] = await deEsteCaso(auditor, 'reprogramacion_por_decidir');
    // 8 de mayo: faltan 59 días, fuera de los 15 de la alerta «por vencer».
    expect(pendiente).toMatchObject({ fecha: '2027-05-08', tono: 'en_plazo' });
    expect(await deEsteCaso(jefatura, 'reprogramacion_por_decidir')).toEqual([]);
  });

  it('la verificación posterior sin resultado aparece cuando vence dentro del plazo de la alerta', async () => {
    const hallazgo = await prisma().hallazgo.findUniqueOrThrow({ where: { id: hallazgoPlan.id } });
    await prisma().verificacionPosterior.create({
      data: { hallazgoId: hallazgo.id, venceEl: new Date('2027-03-01T00:00:00Z') },
    });
    const [verificacion] = await deEsteCaso(auditor, 'verificacion_posterior');
    expect(verificacion).toMatchObject({ fecha: '2027-03-01', tono: 'vencido' });
    // Vencido va antes que lo que vence después: el orden es por urgencia.
    const orden = (await bandeja(auditor)).map((item) => item.tono);
    expect(orden.indexOf('vencido')).toBeLessThan(orden.indexOf('en_plazo'));
  });
});
