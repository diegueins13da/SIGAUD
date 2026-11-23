import 'reflect-metadata';
import { esquemaRespuestaActividad, type RespuestaActividad } from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AlertasServicio } from '../notificaciones/alertas.servicio.js';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/planes';
const ANIO = 2035;
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;
let auditor: Conexion;
let cargoId: string;
const correos: Record<string, string> = {};

const prisma = () => entorno.baseDatos.prisma;
const ruta = (id: string, accion: string) => `${BASE}/${String(ANIO)}/actividades/${id}/${accion}`;

async function actividad(codigo: string): Promise<RespuestaActividad> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(ANIO)}/actividades`, jefatura);
  const encontrada = (cuerpo.datos as unknown[])
    .map((a) => esquemaRespuestaActividad.parse(a))
    .find((a) => a.codigo === codigo);
  if (!encontrada) throw new Error(`No está ${codigo}`);
  return encontrada;
}

/** Los correos que salieron con ese asunto. */
const enviados = (asunto: string) =>
  prisma().mensajeSalida.findMany({
    where: { asunto: { contains: asunto } },
    select: { asunto: true, destinatarios: true, conCopia: true, html: true },
    orderBy: { creadoEn: 'asc' },
  });

const iniciar = (id: string, conexion: Conexion) =>
  entorno.peticion('POST', ruta(id, 'iniciar'), conexion, {
    referenciaPrograma: 'Programa de auditoría 2035.pdf',
    cargoNotificadoId: cargoId,
    independencia: true,
  });

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('rparedes');
  for (const usuario of ['pvega', 'rparedes', 'amolina', 'gerencia', 'consejo', 'crios']) {
    correos[usuario] =
      (await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: usuario } })).correo ??
      '';
  }
  cargoId = (await prisma().cargo.findFirstOrThrow({ where: { eliminadoEn: null } })).id;
  expect(
    (await entorno.peticion('POST', BASE, jefatura, { anio: ANIO, origen: 'en_blanco' })).estado,
  ).toBe(201);
  // Sin unidades de riesgo obligatorio por cubrir, el plan se puede aprobar con sus trabajos continuos.
  const plan = await prisma().planAuditoria.findFirstOrThrow({
    where: { anio: ANIO, eliminadoEn: null },
  });
  await prisma().unidadAuditable.deleteMany({ where: { planId: plan.id } });
  const a1 = (
    await prisma().integranteEquipoAuditoria.findUniqueOrThrow({ where: { codigo: 'A1' } })
  ).id;
  for (const nombre of ['Trabajo uno', 'Trabajo dos', 'Trabajo tres']) {
    const r = await entorno.peticion('POST', `${BASE}/${String(ANIO)}/actividades`, jefatura, {
      nombre,
      tipo: 'continua',
      meses: [3],
      horas: [{ integranteId: a1, horas: 40 }],
    });
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  }
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('avisos del PAAR', () => {
  it('al aprobar el plan avisa al equipo, a la Gerencia y al órgano, no a quien aprobó', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/${String(ANIO)}/aprobar`, jefatura, {
      acta: 'CV-035-2035',
    });
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(204);

    const avisos = await enviados(`PAAR ${String(ANIO)} aprobado`);
    expect(avisos).toHaveLength(1);
    const para = avisos[0]?.destinatarios ?? [];
    expect(para).toEqual(
      expect.arrayContaining([
        correos.rparedes,
        correos.amolina,
        correos.gerencia,
        correos.consejo,
      ]),
    );
    expect(para).not.toContain(correos.pvega);
    expect(avisos[0]?.html).toContain('CV-035-2035');
  });

  it('cada persona del equipo recibe los trabajos que el plan le asignó', async () => {
    const avisos = await enviados(`Trabajos que le asignó el PAAR ${String(ANIO)}`);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toEqual([correos.rparedes]);
    expect(avisos[0]?.html).toContain('Trabajo uno');
    expect(avisos[0]?.html).toContain('40 h');
  });

  it('un Auditor que inicia un trabajo pide la aprobación de la Jefatura', async () => {
    const trabajo = await actividad('C1');
    const respuesta = await iniciar(trabajo.id, auditor);
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
    const avisos = (await enviados('aprobar')).filter((a) =>
      a.html.includes('apruebe su programa de auditoría'),
    );
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toContain(correos.pvega);
    expect(avisos[0]?.destinatarios).not.toContain(correos.rparedes);
  });

  it('al aprobar el programa avisa al Auditor y notifica al área auditada', async () => {
    const trabajo = await actividad('C1');
    expect(
      (await entorno.peticion('POST', ruta(trabajo.id, 'iniciar/aprobar'), jefatura)).estado,
    ).toBe(204);
    const aprobado = await enviados('Programa aprobado: C1');
    expect(aprobado).toHaveLength(1);
    expect(aprobado[0]?.destinatarios).toEqual([correos.rparedes]);

    const area = await enviados('Auditoría Interna inicia un trabajo en su área: C1');
    expect(area).toHaveLength(1);
    expect(area[0]?.destinatarios.length).toBeGreaterThan(0);
  });

  it('al devolver el programa avisa al Auditor con la observación', async () => {
    const trabajo = await actividad('C2');
    await iniciar(trabajo.id, auditor);
    const respuesta = await entorno.peticion(
      'POST',
      ruta(trabajo.id, 'iniciar/devolver'),
      jefatura,
      {
        nota: 'Falta el alcance',
      },
    );
    expect(respuesta.estado).toBe(204);
    const avisos = await enviados('Programa devuelto: C2');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toEqual([correos.rparedes]);
    expect(avisos[0]?.html).toContain('Falta el alcance');
  });

  it('al cerrar un trabajo avisa a la Jefatura', async () => {
    const trabajo = await actividad('C1');
    const respuesta = await entorno.peticion('POST', ruta(trabajo.id, 'cerrar'), auditor, {
      horasReales: 35,
    });
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(204);
    const avisos = await enviados('Trabajo ejecutado: C1');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toContain(correos.pvega);
  });

  it('el aviso de un cambio que no prospera no sale', async () => {
    const trabajo = await actividad('C3');
    // Un Auditor no puede aprobar el programa: se rechaza y no sale ningún correo.
    await iniciar(trabajo.id, auditor);
    expect(
      (await entorno.peticion('POST', ruta(trabajo.id, 'iniciar/aprobar'), auditor)).estado,
    ).toBe(403);
    expect(await enviados('Programa aprobado: C3')).toHaveLength(0);
  });

  it('al anular la aprobación avisa con el motivo y al volver a aprobar y enviar, también', async () => {
    const anulada = await entorno.peticion(
      'POST',
      `${BASE}/${String(ANIO)}/anular-aprobacion`,
      jefatura,
      { motivo: 'El órgano pidió ajustes' },
    );
    expect(anulada.estado, JSON.stringify(anulada.cuerpo)).toBe(204);
    const avisos = await enviados(`Se anuló la aprobación del PAAR ${String(ANIO)}`);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.html).toContain('El órgano pidió ajustes');
    expect(avisos[0]?.destinatarios).not.toContain(correos.pvega);

    await entorno.peticion('POST', `${BASE}/${String(ANIO)}/aprobar`, jefatura, {
      acta: 'CV-036-2035',
    });
    const envio = await entorno.peticion('POST', `${BASE}/${String(ANIO)}/envio`, jefatura, {
      enviadoEl: '2026-11-10',
    });
    expect(envio.estado, JSON.stringify(envio.cuerpo)).toBe(200);
    const enviado = await enviados(`PAAR ${String(ANIO)} enviado al ente de control`);
    expect(enviado).toHaveLength(1);
    expect(enviado[0]?.destinatarios).toEqual(expect.arrayContaining([correos.gerencia]));
  });
});

describe('alertas de fechas del PAAR', () => {
  const hastaElDia = (dia: string) => {
    const destino = new Date(`${dia}T15:00:00Z`).getTime();
    reloj.avanzarMinutos((destino - reloj.ahora().getTime()) / 60_000);
  };

  it('avisa que un trabajo está por empezar, una sola vez, a quien tiene horas y a la Jefatura', async () => {
    const alertas = entorno.aplicacion.get(AlertasServicio);
    hastaElDia('2035-02-20'); // los trabajos pendientes empiezan en marzo
    const primera = await alertas.ejecutarPaar();
    expect(primera.trabajos).toBeGreaterThanOrEqual(1);
    const avisos = await enviados('Trabajo por iniciar: C2');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toEqual(
      expect.arrayContaining([correos.rparedes, correos.pvega]),
    );
    expect(avisos[0]?.html).toContain('9 días');

    await alertas.ejecutarPaar();
    expect(await enviados('Trabajo por iniciar: C2')).toHaveLength(1);
  });

  it('avisa cuando ya debería estar en curso y cuando se atrasó', async () => {
    const alertas = entorno.aplicacion.get(AlertasServicio);
    hastaElDia('2035-03-05');
    await alertas.ejecutarPaar();
    expect(await enviados('Trabajo que debería estar en curso: C2')).toHaveLength(1);

    hastaElDia('2035-04-05');
    await alertas.ejecutarPaar();
    const atrasados = await enviados('Trabajo atrasado: C2');
    expect(atrasados).toHaveLength(1);
    expect(atrasados[0]?.html).toContain('5 días');
    // Los trabajos que ya empezaron o terminaron no se alertan.
    expect(await enviados('Trabajo atrasado: C1')).toHaveLength(0);
    expect(await enviados('Trabajo atrasado: C3')).toHaveLength(0);
  });

  it('avisa a la Jefatura cuando se acerca y cuando pasa la fecha límite de envío del plan', async () => {
    const alertas = entorno.aplicacion.get(AlertasServicio);
    // El reloj de la prueba saltó años: la sesión anterior venció.
    jefatura = await entorno.ingresar('pvega');
    const siguiente = await entorno.peticion('POST', BASE, jefatura, {
      anio: 2036,
      origen: 'en_blanco',
    });
    expect(siguiente.estado, JSON.stringify(siguiente.cuerpo)).toBe(201);
    hastaElDia('2035-12-05'); // el límite es el 15/12 del año anterior al plan
    const cercano = await alertas.ejecutarPaar();
    expect(cercano.envios).toBe(1);
    const avisos = await enviados('El envío del PAAR 2036 al ente de control vence pronto');
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toContain(correos.pvega);
    expect(avisos[0]?.html).toContain('borrador');

    hastaElDia('2035-12-20');
    await alertas.ejecutarPaar();
    expect(await enviados('El envío del PAAR 2036 al ente de control está vencido')).toHaveLength(
      1,
    );
  });
});
