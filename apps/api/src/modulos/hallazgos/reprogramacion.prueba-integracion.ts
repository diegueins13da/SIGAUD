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
let otroAuditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let area: Conexion;
let otraArea: Conexion;
let admin: Conexion;
let cargoDelArea: string;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

/** Hallazgo con el plan aprobado (fecha compromiso 2027-05-01); lo levanta `dueno`. */
async function hallazgoEnCurso(dueno: Conexion = auditor): Promise<string> {
  const informe = await entorno.peticion('POST', '/api/v1/informes', dueno, {
    asunto: 'Informe para probar la reprogramación',
    origen: 'INT',
  });
  const informeId = (informe.cuerpo.datos as { id: string }).id;
  const hallazgo = await entorno.peticion('POST', BASE, dueno, {
    informeId,
    titulo: 'Conciliaciones sin revisar',
    condicion: 'Tres meses sin revisión',
    riesgo: 'medio',
    cargoId: cargoDelArea,
    entregable: 'Conciliaciones firmadas',
  });
  const id = (hallazgo.cuerpo.datos as { id: string }).id;
  await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, dueno, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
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
  await entorno.peticion('POST', `${BASE}/${id}/respuesta`, area, {
    postura: 'acepta',
    accion: 'Revisar cada mes',
    ejecutor: 'Contador General',
    fechaPropuesta: '2027-05-01',
  });
  const aprobado = await entorno.peticion('POST', `${BASE}/${id}/plan-accion/aprobar`, dueno);
  expect(aprobado.estado, JSON.stringify(aprobado.cuerpo)).toBe(204);
  return id;
}

const solicitar = (
  id: string,
  conexion: Conexion,
  fechaNueva: string,
  motivo = 'Cambió el proveedor',
) => entorno.peticion('POST', `${BASE}/${id}/reprogramaciones`, conexion, { fechaNueva, motivo });

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    estado: string;
    fechaCompromiso: string | null;
    fechaCompromisoOriginal: string | null;
    cantidadReprogramaciones: number;
    proximaReprogramacion: string;
    reprogramaciones: {
      id: string;
      fechaOrigen: string;
      fechaNueva: string;
      motivo: string;
      nivel: string;
      estado: string;
      notaDecision: string | null;
    }[];
    acciones: { solicitarReprogramacion: boolean; decidirReprogramacion: boolean };
    eventos: { tipo: string }[];
  };
}

/** Id de la solicitud pendiente. */
async function pendiente(id: string): Promise<string> {
  const solicitud = (await detalle(id)).reprogramaciones.find((r) => r.estado === 'pendiente');
  if (!solicitud) throw new Error('No hay una solicitud pendiente');
  return solicitud.id;
}

const decidir = (
  solicitudId: string,
  accion: 'aprobar' | 'rechazar',
  conexion: Conexion,
  nota?: string,
) =>
  entorno.peticion(
    'POST',
    `/api/v1/reprogramaciones/${solicitudId}/${accion}`,
    conexion,
    nota === undefined ? {} : { nota },
  );

/** Pide y aprueba una reprogramación completa con quien corresponde. */
async function reprogramar(id: string, aprobador: Conexion, fechaNueva: string): Promise<void> {
  expect((await solicitar(id, area, fechaNueva)).estado).toBe(200);
  const aprobada = await decidir(await pendiente(id), 'aprobar', aprobador);
  expect(aprobada.estado, JSON.stringify(aprobada.cuerpo)).toBe(204);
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
  cargoDelArea = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;
  const otro = await prisma().usuario.findFirstOrThrow({
    where: { rolUsuario: { rol: { clave: 'auditado' } }, nombreUsuario: { not: 'crios' } },
  });
  otraArea = await entorno.ingresar(otro.nombreUsuario);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('la aprobación escalonada (RF-48, CA-07.1, CA-07.2)', () => {
  it('la 1.ª la aprueba el auditor dueño y la fecha original se conserva', async () => {
    const id = await hallazgoEnCurso();
    const antes = await detalle(id, area);
    expect(antes).toMatchObject({
      fechaCompromiso: '2027-05-01',
      proximaReprogramacion: 'auditor',
      acciones: { solicitarReprogramacion: true, decidirReprogramacion: false },
    });

    const respuesta = await solicitar(id, area, '2027-06-01');
    expect([respuesta.estado, respuesta.cuerpo.datos]).toEqual([200, { nivel: 'auditor' }]);
    const solicitudId = await pendiente(id);

    // Solo decide el auditor dueño: ni otro auditor, ni la Jefatura ajena, ni la Gerencia.
    for (const conexion of [otroAuditor, jefatura, gerencia]) {
      const rechazo = await decidir(solicitudId, 'aprobar', conexion);
      expect([rechazo.estado, codigo(rechazo.cuerpo)], 'otro rol').toEqual([403, 'PROHIBIDO']);
    }
    for (const conexion of [area, admin]) {
      expect((await decidir(solicitudId, 'aprobar', conexion)).estado).toBe(403);
    }
    expect((await detalle(id, auditor)).acciones.decidirReprogramacion).toBe(true);
    expect((await detalle(id, otroAuditor)).acciones.decidirReprogramacion).toBe(false);
    expect((await detalle(id, area)).acciones.solicitarReprogramacion).toBe(false);

    expect((await decidir(solicitudId, 'aprobar', auditor)).estado).toBe(204);
    const despues = await detalle(id);
    expect(despues).toMatchObject({
      estado: 'en_curso',
      fechaCompromiso: '2027-06-01',
      fechaCompromisoOriginal: '2027-05-01',
      cantidadReprogramaciones: 1,
      proximaReprogramacion: 'jefatura',
      reprogramaciones: [
        {
          fechaOrigen: '2027-05-01',
          fechaNueva: '2027-06-01',
          nivel: 'auditor',
          estado: 'aprobada',
        },
      ],
    });
    expect(despues.eventos.map((e) => e.tipo).slice(-2)).toEqual([
      'reprogramacion_solicitada',
      'reprogramacion_aprobada',
    ]);
    expect(
      await prisma().bitacora.count({
        where: { accion: 'hallazgo.reprogramacion_aprobada', entidadId: id },
      }),
    ).toBe(1);
  });

  it('la 2.ª la aprueba la Jefatura, la 3.ª y siguientes la Gerencia; la original nunca cambia', async () => {
    const id = await hallazgoEnCurso();
    await reprogramar(id, auditor, '2027-06-01');

    const segunda = await solicitar(id, area, '2027-07-01');
    expect(segunda.cuerpo.datos).toEqual({ nivel: 'jefatura' });
    const solicitud2 = await pendiente(id);
    expect((await decidir(solicitud2, 'aprobar', auditor)).estado).toBe(403);
    expect((await decidir(solicitud2, 'aprobar', gerencia)).estado).toBe(403);
    expect((await decidir(solicitud2, 'aprobar', jefatura)).estado).toBe(204);

    const tercera = await solicitar(id, area, '2027-08-01');
    expect(tercera.cuerpo.datos).toEqual({ nivel: 'gerencia' });
    const solicitud3 = await pendiente(id);
    expect((await decidir(solicitud3, 'aprobar', auditor)).estado).toBe(403);
    expect((await decidir(solicitud3, 'aprobar', jefatura)).estado).toBe(403);
    expect((await decidir(solicitud3, 'aprobar', gerencia)).estado).toBe(204);

    // Desde la 3.ª sigue decidiendo la Gerencia.
    await reprogramar(id, gerencia, '2027-09-01');
    expect(await detalle(id)).toMatchObject({
      fechaCompromiso: '2027-09-01',
      fechaCompromisoOriginal: '2027-05-01',
      cantidadReprogramaciones: 4,
      proximaReprogramacion: 'gerencia',
    });
    expect((await detalle(id)).reprogramaciones.map((r) => r.nivel)).toEqual([
      'auditor',
      'jefatura',
      'gerencia',
      'gerencia',
    ]);
  });

  it('si la Jefatura es la dueña, aprueba la 1.ª y la 2.ª; la 3.ª, la Gerencia (Q-08)', async () => {
    const id = await hallazgoEnCurso(jefatura);
    await reprogramar(id, jefatura, '2027-06-01');
    await reprogramar(id, jefatura, '2027-07-01');
    await solicitar(id, area, '2027-08-01');
    const tercera = await pendiente(id);
    expect((await decidir(tercera, 'aprobar', jefatura)).estado).toBe(403);
    expect((await decidir(tercera, 'aprobar', gerencia)).estado).toBe(204);
  });
});

describe('rechazar', () => {
  it('exige el motivo, deja todo como estaba y el área puede volver a pedir', async () => {
    const id = await hallazgoEnCurso();
    await solicitar(id, area, '2027-06-01');
    const solicitudId = await pendiente(id);
    const sinMotivo = await decidir(solicitudId, 'rechazar', auditor);
    expect([sinMotivo.estado, codigo(sinMotivo.cuerpo)]).toEqual([422, 'MOTIVO_REQUERIDO']);
    expect((await decidir(solicitudId, 'rechazar', otroAuditor, 'x')).estado).toBe(403);
    expect((await decidir(solicitudId, 'rechazar', auditor, 'Es demasiado tiempo')).estado).toBe(
      204,
    );

    const despues = await detalle(id, area);
    expect(despues).toMatchObject({
      fechaCompromiso: '2027-05-01',
      cantidadReprogramaciones: 0,
      proximaReprogramacion: 'auditor',
      reprogramaciones: [{ estado: 'rechazada', notaDecision: 'Es demasiado tiempo' }],
      acciones: { solicitarReprogramacion: true },
    });
    // Una rechazada no cuenta: la siguiente sigue siendo del nivel del auditor.
    expect((await solicitar(id, area, '2027-05-20')).cuerpo.datos).toEqual({ nivel: 'auditor' });
  });

  it('una solicitud ya resuelta no se resuelve dos veces', async () => {
    const id = await hallazgoEnCurso();
    await solicitar(id, area, '2027-06-01');
    const solicitudId = await pendiente(id);
    await decidir(solicitudId, 'aprobar', auditor);
    const otra = await decidir(solicitudId, 'aprobar', auditor);
    expect([otra.estado, codigo(otra.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
    expect((await detalle(id)).cantidadReprogramaciones).toBe(1);
  });
});

describe('quién solicita y qué fecha', () => {
  it('solo el área, y una sola solicitud pendiente a la vez', async () => {
    const id = await hallazgoEnCurso();
    expect((await solicitar(id, otraArea, '2027-06-01')).estado).toBe(404);
    for (const conexion of [auditor, jefatura, gerencia, admin]) {
      expect((await solicitar(id, conexion, '2027-06-01')).estado).toBe(403);
    }
    expect((await solicitar(id, area, '2027-06-01')).estado).toBe(200);
    const repetida = await solicitar(id, area, '2027-07-01');
    expect([repetida.estado, codigo(repetida.cuerpo)]).toEqual([422, 'REPROGRAMACION_PENDIENTE']);
  });

  it('la fecha debe ser posterior a hoy y a la compromiso, y el motivo es obligatorio', async () => {
    const id = await hallazgoEnCurso();
    const hoy = await solicitar(id, area, '2027-03-10');
    expect([hoy.estado, codigo(hoy.cuerpo)]).toEqual([422, 'FECHA_NO_FUTURA']);
    const antesDeLaCompromiso = await solicitar(id, area, '2027-04-15');
    expect(antesDeLaCompromiso.estado).toBe(400);
    expect(antesDeLaCompromiso.cuerpo.error.campos).toMatchObject({
      fechaNueva: 'FECHA_NO_POSTERIOR',
    });
    expect((await solicitar(id, area, '2027-05-01')).estado).toBe(400);
    expect((await solicitar(id, area, '2027-06-01', '')).estado).toBe(400);
    expect((await solicitar(id, area, 'pronto')).estado).toBe(400);
    expect((await detalle(id)).reprogramaciones).toEqual([]);
  });

  it('solo con el plan aprobado y el hallazgo en curso', async () => {
    const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Sin plan',
      origen: 'INT',
    });
    const informeId = (informe.cuerpo.datos as { id: string }).id;
    const hallazgo = await entorno.peticion('POST', BASE, auditor, {
      informeId,
      titulo: 'Sin plan',
      condicion: 'x',
      riesgo: 'bajo',
      cargoId: cargoDelArea,
      entregable: 'x',
    });
    await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
      realizadaEl: '2027-03-09',
      numeroActa: 'A',
      asistentes: '',
      respuestaEscrita: true,
    });
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/emitir`, jefatura, {});
    const rechazo = await solicitar(
      (hallazgo.cuerpo.datos as { id: string }).id,
      area,
      '2027-06-01',
    );
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });
});
