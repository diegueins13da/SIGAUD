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
// «Hoy» es 2027-03-10: con riesgo alto el plazo máximo (90 días) termina el 2027-06-08.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let otroAuditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let area: Conexion;
let otraArea: Conexion;
let cargoDelArea: string;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

interface HallazgoCreado {
  id: string;
  informeId: string;
}

/** Informe emitido con un hallazgo en el área de `area`; lo prepara `dueno` (un Auditor o la Jefatura). */
async function hallazgoEmitido(dueno: Conexion, riesgo = 'alto'): Promise<HallazgoCreado> {
  const creado = await entorno.peticion('POST', '/api/v1/informes', dueno, {
    asunto: 'Informe para probar la respuesta',
    origen: 'INT',
  });
  const informeId = (creado.cuerpo.datos as { id: string }).id;
  const hallazgo = await entorno.peticion('POST', BASE, dueno, {
    informeId,
    titulo: 'Conciliaciones sin revisar',
    condicion: 'Tres meses sin revisión',
    riesgo,
    cargoId: cargoDelArea,
    entregable: 'Conciliaciones firmadas',
  });
  expect(hallazgo.estado, JSON.stringify(hallazgo.cuerpo)).toBe(201);
  const conReunion = await entorno.peticion(
    'PUT',
    `/api/v1/informes/${informeId}/reunion-cierre`,
    dueno,
    {
      realizadaEl: '2027-03-09',
      numeroActa: 'ACTA-1',
      asistentes: '',
      respuestaEscrita: true,
    },
  );
  expect(conReunion.estado).toBe(204);
  if (dueno !== jefatura) {
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, dueno, {});
  }
  const emitido = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeId}/emitir`,
    jefatura,
    {},
  );
  expect(emitido.estado, JSON.stringify(emitido.cuerpo)).toBe(204);
  return { id: (hallazgo.cuerpo.datos as { id: string }).id, informeId };
}

const aceptar = (id: string, conexion: Conexion, fechaPropuesta: string, cambios: object = {}) =>
  entorno.peticion('POST', `${BASE}/${id}/respuesta`, conexion, {
    postura: 'acepta',
    accion: 'Revisar las conciliaciones cada mes',
    ejecutor: 'Contador General',
    fechaPropuesta,
    ...cambios,
  });

const accion = (id: string, ruta: string, conexion: Conexion, cuerpo: object = {}) =>
  entorno.peticion('POST', `${BASE}/${id}/${ruta}`, conexion, cuerpo);

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    estado: string;
    alerta: string | null;
    fechaCompromiso: string | null;
    fechaCompromisoOriginal: string | null;
    cerradoEl: string | null;
    plazoMaximo: { dias: number; fechaLimite: string };
    planAccion: { estado: string; excedePlazo: boolean; notaRevision: string | null } | null;
    riesgoAsumido: { estado: string; justificacion: string } | null;
    acciones: {
      responder: boolean;
      revisarPlan: boolean;
      decidirDiscrepancia: boolean;
    };
    eventos: { tipo: string }[];
  };
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  otroAuditor = await entorno.ingresar('rparedes');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  area = await entorno.ingresar('crios');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  const titular = await prisma().titularCargo.findFirstOrThrow({
    where: { usuarioId: usuario.id, hasta: null },
  });
  cargoDelArea = titular.cargoId;
  // Otro auditado, de otra área.
  const otro = await prisma().usuario.findFirstOrThrow({
    where: { rolUsuario: { rol: { clave: 'auditado' } }, nombreUsuario: { not: 'crios' } },
  });
  otraArea = await entorno.ingresar(otro.nombreUsuario);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('el área acepta con un plan (RF-41, RF-42)', () => {
  it('dentro del plazo: el auditor dueño aprueba y la fecha propuesta es la fecha compromiso', async () => {
    const { id } = await hallazgoEmitido(auditor);
    const antes = await detalle(id, area);
    expect(antes).toMatchObject({
      estado: 'esperando_respuesta',
      plazoMaximo: { dias: 90, fechaLimite: '2027-06-08' },
      acciones: { responder: true, revisarPlan: false },
    });

    const respuesta = await aceptar(id, area, '2027-05-01');
    expect([respuesta.estado, respuesta.cuerpo.datos]).toEqual([
      200,
      { requiereJefatura: false, fechaLimite: '2027-06-08' },
    ]);
    const enviado = await detalle(id, auditor);
    expect(enviado).toMatchObject({
      estado: 'plan_por_aprobar_auditor',
      planAccion: { estado: 'pendiente_auditor', excedePlazo: false },
      acciones: { responder: false, revisarPlan: true },
    });
    expect((await detalle(id, area)).acciones.responder).toBe(false);

    expect((await accion(id, 'plan-accion/aprobar', auditor)).estado).toBe(204);
    const aprobado = await detalle(id);
    expect(aprobado).toMatchObject({
      estado: 'en_curso',
      fechaCompromiso: '2027-05-01',
      fechaCompromisoOriginal: '2027-05-01',
      alerta: 'en_plazo',
      planAccion: { estado: 'aprobado' },
    });
    expect(aprobado.eventos.map((e) => e.tipo)).toEqual([
      'creado',
      'plan_enviado',
      'plan_aprobado',
    ]);
    expect(
      await prisma().bitacora.count({ where: { accion: 'hallazgo.plan_aprobado', entidadId: id } }),
    ).toBe(1);
  });

  it('el último día del plazo todavía cabe; el siguiente exige a la Jefatura', async () => {
    const dentro = await hallazgoEmitido(auditor);
    expect((await aceptar(dentro.id, area, '2027-06-08')).cuerpo.datos).toMatchObject({
      requiereJefatura: false,
    });
    const fuera = await hallazgoEmitido(auditor);
    expect((await aceptar(fuera.id, area, '2027-06-09')).cuerpo.datos).toMatchObject({
      requiereJefatura: true,
    });
  });

  it('el plazo depende del riesgo del hallazgo', async () => {
    const { id } = await hallazgoEmitido(auditor, 'bajo');
    expect((await detalle(id, area)).plazoMaximo).toEqual({ dias: 365, fechaLimite: '2028-03-09' });
    expect((await aceptar(id, area, '2028-03-01')).cuerpo.datos).toMatchObject({
      requiereJefatura: false,
    });
  });

  it('valida los datos y la fecha', async () => {
    const { id } = await hallazgoEmitido(auditor);
    const hoy = await aceptar(id, area, '2027-03-10');
    expect([hoy.estado, codigo(hoy.cuerpo)]).toEqual([422, 'FECHA_NO_FUTURA']);
    expect((await aceptar(id, area, '2027-01-01')).estado).toBe(422);
    expect((await aceptar(id, area, '2027-05-01', { accion: '' })).estado).toBe(400);
    expect((await aceptar(id, area, 'mañana')).estado).toBe(400);
    expect(
      (await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, { postura: 'otra' })).estado,
    ).toBe(400);
    // Nada de lo anterior cambió el hallazgo.
    expect((await detalle(id)).estado).toBe('esperando_respuesta');
  });

  it('solo responde el titular o suplente del área; el resto de roles no', async () => {
    const { id } = await hallazgoEmitido(auditor);
    expect((await aceptar(id, otraArea, '2027-05-01')).estado).toBe(404);
    for (const conexion of [auditor, jefatura, gerencia]) {
      expect((await aceptar(id, conexion, '2027-05-01')).estado).toBe(403);
    }
  });

  it('un hallazgo de un informe sin emitir no se responde, y no se responde dos veces', async () => {
    const creado = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Sin emitir',
      origen: 'INT',
    });
    const informeId = (creado.cuerpo.datos as { id: string }).id;
    const borrador = await entorno.peticion('POST', BASE, auditor, {
      informeId,
      titulo: 'Borrador',
      condicion: 'x',
      riesgo: 'alto',
      cargoId: cargoDelArea,
      entregable: 'x',
    });
    const idBorrador = (borrador.cuerpo.datos as { id: string }).id;
    expect((await aceptar(idBorrador, area, '2027-05-01')).estado).toBe(404);

    const { id } = await hallazgoEmitido(auditor);
    expect((await aceptar(id, area, '2027-05-01')).estado).toBe(200);
    const repetida = await aceptar(id, area, '2027-05-02');
    expect([repetida.estado, codigo(repetida.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });
});

describe('revisión del plan (SoD-3)', () => {
  it('solo el auditor dueño aprueba el 1.er nivel; otro auditor y la Jefatura ajena no', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-05-01');
    for (const conexion of [otroAuditor, jefatura]) {
      const rechazo = await accion(id, 'plan-accion/aprobar', conexion);
      expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([403, 'PROHIBIDO']);
    }
    for (const conexion of [area, gerencia]) {
      expect((await accion(id, 'plan-accion/aprobar', conexion)).estado).toBe(403);
    }
    expect((await detalle(id, otroAuditor)).acciones.revisarPlan).toBe(false);
    expect((await detalle(id, jefatura)).acciones.revisarPlan).toBe(false);
  });

  it('con la fecha fuera del plazo, tras el auditor aprueba la Jefatura', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-08-01');
    expect((await accion(id, 'plan-accion/aprobar', auditor)).estado).toBe(204);
    const enJefatura = await detalle(id, jefatura);
    expect(enJefatura).toMatchObject({
      estado: 'plan_por_aprobar_jefatura',
      planAccion: { estado: 'pendiente_jefatura', excedePlazo: true },
      acciones: { revisarPlan: true },
    });
    // Ya no le toca al auditor.
    expect((await detalle(id, auditor)).acciones.revisarPlan).toBe(false);
    expect((await accion(id, 'plan-accion/aprobar', auditor)).estado).toBe(403);

    expect((await accion(id, 'plan-accion/aprobar', jefatura)).estado).toBe(204);
    expect(await detalle(id)).toMatchObject({
      estado: 'en_curso',
      fechaCompromiso: '2027-08-01',
      planAccion: { estado: 'aprobado' },
    });
    expect((await detalle(id)).eventos.map((e) => e.tipo)).toContain('plan_aprobado_auditor');
  });

  it('si el dueño es la Jefatura aprueba una sola vez, aun fuera del plazo (SoD-5)', async () => {
    const { id } = await hallazgoEmitido(jefatura);
    await aceptar(id, area, '2027-08-01');
    expect((await accion(id, 'plan-accion/aprobar', jefatura)).estado).toBe(204);
    expect(await detalle(id, jefatura)).toMatchObject({ estado: 'en_curso' });
  });

  it('se devuelve con una observación y el área vuelve a responder, reemplazando el plan', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-05-01');
    expect((await accion(id, 'plan-accion/devolver', auditor, {})).estado).toBe(400);
    expect((await accion(id, 'plan-accion/devolver', otroAuditor, { nota: 'x' })).estado).toBe(403);
    expect(
      (await accion(id, 'plan-accion/devolver', auditor, { nota: 'Falta precisar el responsable' }))
        .estado,
    ).toBe(204);
    const devuelto = await detalle(id, area);
    expect(devuelto).toMatchObject({
      estado: 'plan_devuelto',
      planAccion: { estado: 'devuelto', notaRevision: 'Falta precisar el responsable' },
      acciones: { responder: true },
    });

    expect((await aceptar(id, area, '2027-05-15')).estado).toBe(200);
    const planes = await prisma().planAccion.findMany({
      where: { hallazgoId: id },
      orderBy: { enviadoEn: 'asc' },
    });
    expect(planes.map((p) => p.estado)).toEqual(['reemplazado', 'pendiente_auditor']);
    expect((await accion(id, 'plan-accion/aprobar', auditor)).estado).toBe(204);
    expect((await detalle(id)).fechaCompromiso).toBe('2027-05-15');
  });

  it('la Jefatura también devuelve en el 2.º nivel', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-09-01');
    await accion(id, 'plan-accion/aprobar', auditor);
    expect(
      (await accion(id, 'plan-accion/devolver', jefatura, { nota: 'Plazo demasiado largo' }))
        .estado,
    ).toBe(204);
    expect(await detalle(id)).toMatchObject({
      estado: 'plan_devuelto',
      planAccion: { notaRevision: 'Plazo demasiado largo' },
    });
  });
});

describe('discrepancia (RF-43)', () => {
  const discrepar = (id: string) =>
    entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
      postura: 'discrepa',
      argumento: 'Las conciliaciones se revisan, falta el archivo del acta',
    });

  it('el área discrepa y el auditor mantiene el hallazgo: el área debe presentar un plan', async () => {
    const { id } = await hallazgoEmitido(auditor);
    expect((await discrepar(id)).estado).toBe(200);
    expect(await detalle(id, auditor)).toMatchObject({
      estado: 'discrepancia',
      planAccion: { estado: 'discrepancia_abierta' },
      acciones: { decidirDiscrepancia: true, revisarPlan: false },
    });
    expect((await accion(id, 'discrepancia/mantener', otroAuditor, { nota: 'x' })).estado).toBe(
      403,
    );
    expect((await accion(id, 'discrepancia/mantener', auditor, {})).estado).toBe(400);
    expect(
      (await accion(id, 'discrepancia/mantener', auditor, { nota: 'Falta evidencia' })).estado,
    ).toBe(204);
    expect(await detalle(id, area)).toMatchObject({
      estado: 'plan_devuelto',
      acciones: { responder: true },
    });
    expect((await aceptar(id, area, '2027-05-01')).estado).toBe(200);
  });

  it('el auditor acepta el descargo: el hallazgo queda desestimado y cerrado hoy', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await discrepar(id);
    expect((await accion(id, 'discrepancia/aceptar', otroAuditor)).estado).toBe(403);
    expect((await accion(id, 'discrepancia/aceptar', auditor)).estado).toBe(204);
    expect(await detalle(id)).toMatchObject({
      estado: 'desestimado',
      alerta: 'cerrado',
      cerradoEl: '2027-03-10',
      planAccion: { estado: 'discrepancia_aceptada' },
    });
    // Un hallazgo cerrado no admite más decisiones.
    expect((await accion(id, 'discrepancia/aceptar', auditor)).estado).toBe(409);
  });

  it('solo se decide ante una discrepancia', async () => {
    const { id } = await hallazgoEmitido(auditor);
    const rechazo = await accion(id, 'discrepancia/aceptar', auditor);
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });
});

describe('el área propone asumir el riesgo (RF-41, RF-44)', () => {
  it('queda pendiente de la Gerencia con su justificación', async () => {
    const { id } = await hallazgoEmitido(auditor);
    const respuesta = await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
      postura: 'asume_riesgo',
      justificacion: 'El costo de corregirlo supera el riesgo',
    });
    expect(respuesta.estado).toBe(200);
    expect(await detalle(id)).toMatchObject({
      estado: 'riesgo_por_aprobar_gerencia',
      riesgoAsumido: {
        estado: 'pendiente_gerencia',
        justificacion: 'El costo de corregirlo supera el riesgo',
      },
    });
    // Mientras la Gerencia decide, el área no vuelve a responder ni el auditor revisa un plan.
    expect((await aceptar(id, area, '2027-05-01')).estado).toBe(409);
    expect((await accion(id, 'plan-accion/aprobar', auditor)).estado).toBe(409);
  });
});

describe('avisos de las decisiones que vuelven al área', () => {
  /** Los correos que salieron con ese asunto para ese hallazgo. */
  async function correos(id: string, asunto: string) {
    const { codigo } = await prisma().hallazgo.findUniqueOrThrow({
      where: { id },
      select: { codigo: true },
    });
    return prisma().mensajeSalida.findMany({
      where: { asunto: `${asunto}: ${codigo}` },
      select: { destinatarios: true, html: true },
    });
  }
  const correoDelArea = async () =>
    (await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } })).correo;

  it('al aprobar el plan, el área recibe la fecha compromiso y quien aprobó no se avisa a sí mismo', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-05-01');
    expect((await accion(id, 'plan-accion/aprobar', auditor)).estado).toBe(204);
    const enviados = await correos(id, 'Plan de acción aprobado');
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.destinatarios).toContain(await correoDelArea());
    expect(enviados[0]?.html).toContain('2027-05-01');
    const auditorCorreo = (
      await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'amolina' } })
    ).correo;
    expect(enviados[0]?.destinatarios).not.toContain(auditorCorreo);
  });

  it('al devolver el plan, el área recibe el aviso para corregirlo', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-05-01');
    await accion(id, 'plan-accion/devolver', auditor, { nota: 'Falta precisar el responsable' });
    const enviados = await correos(id, 'Plan de acción devuelto');
    expect(enviados).toHaveLength(1);
    expect(enviados[0]?.destinatarios).toContain(await correoDelArea());
  });

  it('ante una discrepancia, el área sabe si se mantiene el hallazgo o se acepta su descargo', async () => {
    const discrepar = (hallazgoId: string) =>
      entorno.peticion('POST', `${BASE}/${hallazgoId}/respuesta`, area, {
        postura: 'discrepa',
        argumento: 'Las conciliaciones se revisan, falta el archivo del acta',
      });
    const mantenido = (await hallazgoEmitido(auditor)).id;
    await discrepar(mantenido);
    await accion(mantenido, 'discrepancia/mantener', auditor, { nota: 'Falta evidencia' });
    expect(await correos(mantenido, 'Se mantiene el hallazgo')).toHaveLength(1);

    const aceptado = (await hallazgoEmitido(auditor)).id;
    await discrepar(aceptado);
    await accion(aceptado, 'discrepancia/aceptar', auditor);
    expect(await correos(aceptado, 'Descargo aceptado')).toHaveLength(1);
  });

  it('una decisión que no prospera no deja aviso', async () => {
    const { id } = await hallazgoEmitido(auditor);
    await aceptar(id, area, '2027-05-01');
    // Otro auditor no puede aprobar: el cambio se rechaza y el correo no sale.
    expect((await accion(id, 'plan-accion/aprobar', otroAuditor)).estado).toBe(403);
    expect(await correos(id, 'Plan de acción aprobado')).toHaveLength(0);
  });
});
