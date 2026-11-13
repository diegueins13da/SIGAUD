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
// «Hoy» es 2027-03-10: la verificación posterior (180 días) vence el 2027-09-06.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let otroAuditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let area: Conexion;
let admin: Conexion;
let cargoDelArea: string;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

interface Cerrado {
  id: string;
  codigo: string;
  informeId: string;
}

/** Hallazgo cerrado como completado: de riesgo alto lleva verificación posterior programada. */
async function hallazgoCerrado(riesgo: string): Promise<Cerrado> {
  const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
    asunto: 'Informe para probar la verificación posterior',
    origen: 'INT',
  });
  const informeId = (informe.cuerpo.datos as { id: string }).id;
  const hallazgo = await entorno.peticion('POST', BASE, auditor, {
    informeId,
    titulo: 'Falta de segregación en la revisión',
    condicion: 'Quien prepara también revisa',
    criterio: 'El manual exige un revisor independiente',
    causaRaiz: 'No hay revisor asignado',
    recomendacion: 'Asignar un revisor',
    riesgo,
    cargoId: cargoDelArea,
    entregable: 'Matriz de revisores',
  });
  const datosHallazgo = hallazgo.cuerpo.datos as { id: string; codigo: string };
  const id = datosHallazgo.id;
  await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
  await entorno.peticion('POST', `/api/v1/informes/${informeId}/emitir`, jefatura, {});
  await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
    postura: 'acepta',
    accion: 'Asignar un revisor',
    ejecutor: 'Contador General',
    fechaPropuesta: '2027-05-01',
  });
  await entorno.peticion('POST', `${BASE}/${id}/plan-accion/aprobar`, auditor);
  await entorno.peticion('POST', `${BASE}/${id}/evidencias`, area, {
    nombre: 'Matriz de revisores',
    url: 'https://horizonte.sharepoint.com/sites/tesoreria/matriz.xlsx',
  });
  await entorno.peticion('POST', `${BASE}/${id}/evidencias/enviar`, area, {});
  await entorno.peticion('POST', `${BASE}/${id}/evidencias/validar`, auditor, {});
  if (riesgo === 'alto')
    await entorno.peticion('POST', `${BASE}/${id}/cierre/aprobar`, jefatura, {});
  return { id, codigo: datosHallazgo.codigo, informeId };
}

const verificar = (id: string, conexion: Conexion, cuerpo: object) =>
  entorno.peticion('POST', `${BASE}/${id}/verificacion`, conexion, cuerpo);

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    codigo: string;
    titulo: string;
    estado: string;
    riesgo: string;
    condicion: string;
    criterio: string;
    cargo: { id: string };
    reincidenciaDe: { id: string; codigo: string } | null;
    entregable: { descripcion: string } | null;
    verificacionPosterior: {
      venceEl: string;
      vencida: boolean;
      resultado: string | null;
      nota: string | null;
      hallazgoNuevo: { id: string; codigo: string } | null;
    } | null;
    acciones: { registrarVerificacion: boolean; reabrir: boolean; responder: boolean };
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
  admin = await entorno.ingresar('admin');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  const titular = await prisma().titularCargo.findFirstOrThrow({
    where: { usuarioId: usuario.id, hasta: null },
  });
  await prisma().titularCargo.update({
    where: { id: titular.id },
    data: { correoTitular: 'responsable@coac.test' },
  });
  cargoDelArea = titular.cargoId;
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('implementación confirmada', () => {
  it('el auditor dueño la registra y el hallazgo ya no se reabre', async () => {
    const { id } = await hallazgoCerrado('alto');
    const antes = await detalle(id);
    expect(antes).toMatchObject({
      verificacionPosterior: { venceEl: '2027-09-06', vencida: false, resultado: null },
      acciones: { registrarVerificacion: true, reabrir: true },
    });

    const respuesta = await verificar(id, auditor, { resultado: 'confirmada' });
    expect([respuesta.estado, respuesta.cuerpo.datos]).toEqual([200, { hallazgoNuevo: null }]);
    const despues = await detalle(id);
    expect(despues).toMatchObject({
      estado: 'completado',
      verificacionPosterior: { resultado: 'confirmada', hallazgoNuevo: null },
      acciones: { registrarVerificacion: false, reabrir: false },
    });
    expect(despues.eventos.at(-1)).toMatchObject({ tipo: 'verificacion_registrada' });
    expect(
      await prisma().bitacora.count({
        where: { accion: 'hallazgo.verificacion_registrada', entidadId: id },
      }),
    ).toBe(1);

    const repetida = await verificar(id, auditor, { resultado: 'confirmada' });
    expect([repetida.estado, codigo(repetida.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });

  it('puede llevar una nota opcional', async () => {
    const { id } = await hallazgoCerrado('alto');
    await verificar(id, auditor, {
      resultado: 'confirmada',
      nota: 'Se revisó una muestra de seis meses',
    });
    expect((await detalle(id)).verificacionPosterior?.nota).toBe(
      'Se revisó una muestra de seis meses',
    );
  });
});

describe('reincidente (CA-08.1)', () => {
  it('exige lo encontrado y crea el hallazgo <original>-R vinculado, de riesgo alto', async () => {
    const original = await hallazgoCerrado('alto');
    const sinNota = await verificar(original.id, auditor, { resultado: 'reincidente' });
    expect([sinNota.estado, codigo(sinNota.cuerpo)]).toEqual([422, 'MOTIVO_REQUERIDO']);

    const antesDeAvisos = await prisma().mensajeSalida.count();
    const respuesta = await verificar(original.id, auditor, {
      resultado: 'reincidente',
      nota: 'El revisor asignado no firma las conciliaciones',
    });
    expect(respuesta.estado).toBe(200);
    const { hallazgoNuevo } = respuesta.cuerpo.datos as {
      hallazgoNuevo: { id: string; codigo: string };
    };
    expect(hallazgoNuevo.codigo).toBe(`${original.codigo}-R`);

    const nuevo = await detalle(hallazgoNuevo.id, auditor);
    expect(nuevo).toMatchObject({
      codigo: `${original.codigo}-R`,
      titulo: 'Reincidencia: Falta de segregación en la revisión',
      estado: 'esperando_respuesta',
      riesgo: 'alto',
      condicion: 'El revisor asignado no firma las conciliaciones',
      criterio: 'El manual exige un revisor independiente',
      reincidenciaDe: { id: original.id, codigo: original.codigo },
      entregable: { descripcion: 'Matriz de revisores' },
    });
    expect(nuevo.cargo.id).toBe(cargoDelArea);
    expect(nuevo.eventos.map((e) => e.tipo)).toEqual(['creado']);

    // El original queda completado, con el resultado y el vínculo al hallazgo nuevo.
    expect(await detalle(original.id)).toMatchObject({
      estado: 'completado',
      verificacionPosterior: {
        resultado: 'reincidente',
        nota: 'El revisor asignado no firma las conciliaciones',
        hallazgoNuevo: { id: hallazgoNuevo.id, codigo: `${original.codigo}-R` },
      },
    });

    // El área lo ve y puede responder, y se le avisó por correo.
    expect((await detalle(hallazgoNuevo.id, area)).acciones.responder).toBe(true);
    const aviso = await prisma().mensajeSalida.findFirst({
      where: { asunto: { contains: original.codigo } },
      orderBy: { creadoEn: 'desc' },
    });
    expect(await prisma().mensajeSalida.count()).toBe(antesDeAvisos + 1);
    expect(aviso?.destinatarios).toContain('responsable@coac.test');
    expect(aviso?.html).toContain(`${original.codigo}-R`);

    // Pertenece al mismo informe y a su lista de hallazgos.
    const lista = await entorno.peticion('GET', `${BASE}?informeId=${original.informeId}`, auditor);
    expect((lista.cuerpo.datos as { codigo: string }[]).map((h) => h.codigo).sort()).toEqual(
      [original.codigo, `${original.codigo}-R`].sort(),
    );
  });

  it('el hallazgo de reincidencia sigue su ciclo y tiene su propio código', async () => {
    const original = await hallazgoCerrado('alto');
    const respuesta = await verificar(original.id, auditor, {
      resultado: 'reincidente',
      nota: 'Sigue sin revisor',
    });
    const { hallazgoNuevo } = respuesta.cuerpo.datos as { hallazgoNuevo: { id: string } };
    const aceptada = await entorno.peticion('POST', `${BASE}/${hallazgoNuevo.id}/respuesta`, area, {
      postura: 'acepta',
      accion: 'Nombrar un revisor',
      ejecutor: 'Contador General',
      fechaPropuesta: '2027-06-01',
    });
    expect(aceptada.estado).toBe(200);
    expect((await detalle(hallazgoNuevo.id, auditor)).estado).toBe('plan_por_aprobar_auditor');
  });
});

describe('quién y cuándo', () => {
  it('solo el auditor dueño registra; ni otro auditor, ni la Jefatura ajena, ni los demás roles', async () => {
    const { id } = await hallazgoCerrado('alto');
    for (const conexion of [otroAuditor, jefatura]) {
      const rechazo = await verificar(id, conexion, { resultado: 'confirmada' });
      expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([403, 'PROHIBIDO']);
    }
    for (const conexion of [area, gerencia, admin]) {
      expect((await verificar(id, conexion, { resultado: 'confirmada' })).estado).toBe(403);
    }
    expect((await detalle(id, otroAuditor)).acciones.registrarVerificacion).toBe(false);
    expect((await detalle(id)).verificacionPosterior?.resultado).toBeNull();
  });

  it('valida el resultado', async () => {
    const { id } = await hallazgoCerrado('alto');
    expect((await verificar(id, auditor, {})).estado).toBe(400);
    expect((await verificar(id, auditor, { resultado: 'quizás' })).estado).toBe(400);
  });

  it('un hallazgo de riesgo medio no tiene verificación posterior', async () => {
    const { id } = await hallazgoCerrado('medio');
    expect((await detalle(id)).verificacionPosterior).toBeNull();
    const rechazo = await verificar(id, auditor, { resultado: 'confirmada' });
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });

  it('con el hallazgo todavía en curso no hay nada que verificar', async () => {
    const { id } = await hallazgoCerrado('alto');
    await entorno.peticion('POST', `${BASE}/${id}/reabrir`, auditor, {
      motivo: 'Se cerró antes de tiempo',
    });
    const rechazo = await verificar(id, auditor, { resultado: 'confirmada' });
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });

  it('desde el día del vencimiento la verificación aparece vencida (pendiente para el auditor)', async () => {
    const { id } = await hallazgoCerrado('alto');
    expect((await detalle(id)).verificacionPosterior?.vencida).toBe(false);
    reloj.avanzarDias(180);
    // Seis meses después la sesión ya expiró por inactividad: se ingresa de nuevo.
    auditor = await entorno.ingresar('amolina');
    expect((await detalle(id)).verificacionPosterior).toMatchObject({
      venceEl: '2027-09-06',
      vencida: true,
    });
  });
});
