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

/** Hallazgo con las evidencias ya enviadas a revisión (un enlace de SharePoint basta como evidencia). */
async function conEvidenciasEnviadas(dueno: Conexion, riesgo: string): Promise<string> {
  const informe = await entorno.peticion('POST', '/api/v1/informes', dueno, {
    asunto: 'Informe para probar el cierre',
    origen: 'INT',
  });
  const informeId = (informe.cuerpo.datos as { id: string }).id;
  const hallazgo = await entorno.peticion('POST', BASE, dueno, {
    informeId,
    titulo: 'Conciliaciones sin revisar',
    condicion: 'Tres meses sin revisión',
    riesgo,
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
  await subirEnlace(id);
  const enviado = await entorno.peticion('POST', `${BASE}/${id}/evidencias/enviar`, area, {});
  expect(enviado.estado, JSON.stringify(enviado.cuerpo)).toBe(204);
  return id;
}

const subirEnlace = (id: string) =>
  entorno.peticion('POST', `${BASE}/${id}/evidencias`, area, {
    nombre: `Matriz ${String(Math.random()).slice(2, 8)}`,
    url: 'https://horizonte.sharepoint.com/sites/tesoreria/matriz.xlsx',
  });

const accion = (id: string, ruta: string, conexion: Conexion, cuerpo: object = {}) =>
  entorno.peticion('POST', `${BASE}/${id}/${ruta}`, conexion, cuerpo);

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    estado: string;
    alerta: string | null;
    cerradoEl: string | null;
    porcentajeAvance: number;
    entregable: { estado: string; notaDevolucion: string | null };
    verificacionPosterior: { venceEl: string; resultado: string | null } | null;
    acciones: {
      validarEvidencias: boolean;
      aprobarCierre: boolean;
      reabrir: boolean;
      gestionarEvidencias: boolean;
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
  admin = await entorno.ingresar('admin');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  cargoDelArea = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('riesgo medio o bajo: el auditor valida y cierra', () => {
  it('queda completado, cerrado hoy, con el entregable aprobado y sin verificación posterior', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'medio');
    const antes = await detalle(id, auditor);
    expect(antes.acciones).toMatchObject({ validarEvidencias: true, aprobarCierre: false });

    expect((await accion(id, 'evidencias/validar', auditor)).estado).toBe(204);
    const cerrado = await detalle(id);
    expect(cerrado).toMatchObject({
      estado: 'completado',
      alerta: 'cerrado',
      cerradoEl: '2027-03-10',
      porcentajeAvance: 100,
      entregable: { estado: 'aprobado' },
      verificacionPosterior: null,
      acciones: { validarEvidencias: false, reabrir: true },
    });
    expect(cerrado.eventos.map((e) => e.tipo).slice(-2)).toEqual([
      'evidencias_enviadas',
      'hallazgo_cerrado',
    ]);
    expect(
      await prisma().bitacora.count({ where: { accion: 'hallazgo.cerrado', entidadId: id } }),
    ).toBe(1);
    // Cerrado, el área ya no toca las evidencias (CA-06.3).
    expect((await detalle(id, area)).acciones.gestionarEvidencias).toBe(false);
  });
});

describe('riesgo alto: dos personas distintas (SoD-4, CA-06.1)', () => {
  it('el auditor valida, la Jefatura aprueba y se programa la verificación posterior', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'alto');
    expect((await accion(id, 'evidencias/validar', auditor)).estado).toBe(204);
    const enJefatura = await detalle(id);
    expect(enJefatura).toMatchObject({
      estado: 'evidencia_por_aprobar_jefatura',
      entregable: { estado: 'pendiente_jefatura' },
      verificacionPosterior: null,
      acciones: { validarEvidencias: false, aprobarCierre: false },
    });
    expect((await detalle(id, jefatura)).acciones.aprobarCierre).toBe(true);

    // El auditor no aprueba el 2.º nivel ni valida otra vez.
    expect((await accion(id, 'cierre/aprobar', auditor)).estado).toBe(403);
    const otra = await accion(id, 'evidencias/validar', auditor);
    expect([otra.estado, codigo(otra.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);

    expect((await accion(id, 'cierre/aprobar', jefatura)).estado).toBe(204);
    expect(await detalle(id)).toMatchObject({
      estado: 'completado',
      cerradoEl: '2027-03-10',
      entregable: { estado: 'aprobado' },
      verificacionPosterior: { venceEl: '2027-09-06', resultado: null },
    });
    const filaEntregable = await prisma().entregableHallazgo.findUniqueOrThrow({
      where: { hallazgoId: id },
    });
    expect(filaEntregable.validadoPor).not.toBeNull();
    expect(filaEntregable.aprobadoPor).not.toBeNull();
    expect(filaEntregable.validadoPor).not.toBe(filaEntregable.aprobadoPor);
  });

  it('si el dueño es la Jefatura, ella valida y cierra (SoD-5)', async () => {
    const id = await conEvidenciasEnviadas(jefatura, 'alto');
    expect((await accion(id, 'evidencias/validar', jefatura)).estado).toBe(204);
    expect(await detalle(id, jefatura)).toMatchObject({
      estado: 'completado',
      verificacionPosterior: { venceEl: '2027-09-06' },
    });
  });

  it('la Jefatura devuelve el cierre y el área vuelve a preparar', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'alto');
    await accion(id, 'evidencias/validar', auditor);
    expect((await accion(id, 'cierre/devolver', jefatura, {})).estado).toBe(400);
    expect((await accion(id, 'cierre/devolver', auditor, { nota: 'x' })).estado).toBe(403);
    expect(
      (await accion(id, 'cierre/devolver', jefatura, { nota: 'Falta el acta firmada' })).estado,
    ).toBe(204);
    expect(await detalle(id, area)).toMatchObject({
      estado: 'en_curso',
      entregable: { estado: 'devuelto', notaDevolucion: 'Falta el acta firmada' },
      acciones: { gestionarEvidencias: true },
    });
    const fila = await prisma().entregableHallazgo.findUniqueOrThrow({ where: { hallazgoId: id } });
    expect(fila.validadoPor).toBeNull();
  });
});

describe('quién revisa y cuándo (SoD-3, SoD-4)', () => {
  it('solo el auditor dueño valida; ni otro auditor ni la Jefatura ajena, ni los demás roles', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'medio');
    for (const conexion of [otroAuditor, jefatura]) {
      const rechazo = await accion(id, 'evidencias/validar', conexion);
      expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([403, 'PROHIBIDO']);
    }
    for (const conexion of [area, gerencia, admin]) {
      expect((await accion(id, 'evidencias/validar', conexion)).estado).toBe(403);
    }
    expect((await detalle(id, otroAuditor)).acciones.validarEvidencias).toBe(false);
    expect((await detalle(id, jefatura)).acciones.validarEvidencias).toBe(false);
    expect((await detalle(id)).estado).toBe('evidencia_por_validar_auditor');
  });

  it('devolver las evidencias exige la observación y las devuelve al área', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'medio');
    expect((await accion(id, 'evidencias/devolver', auditor, {})).estado).toBe(400);
    expect((await accion(id, 'evidencias/devolver', otroAuditor, { nota: 'x' })).estado).toBe(403);
    expect(
      (await accion(id, 'evidencias/devolver', auditor, { nota: 'Falta la firma del contador' }))
        .estado,
    ).toBe(204);
    expect(await detalle(id, area)).toMatchObject({
      estado: 'en_curso',
      entregable: { estado: 'devuelto', notaDevolucion: 'Falta la firma del contador' },
    });
    // El área corrige y vuelve a enviar.
    expect((await subirEnlace(id)).estado).toBe(201);
    expect((await accion(id, 'evidencias/enviar', area)).estado).toBe(204);
    expect((await detalle(id)).estado).toBe('evidencia_por_validar_auditor');
  });

  it('sin evidencias enviadas no hay nada que validar, devolver ni aprobar', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'alto');
    await accion(id, 'evidencias/retirar', area);
    for (const [ruta, conexion, cuerpo] of [
      ['evidencias/validar', auditor, {}],
      ['evidencias/devolver', auditor, { nota: 'x' }],
      ['cierre/aprobar', jefatura, {}],
      ['cierre/devolver', jefatura, { nota: 'x' }],
    ] as const) {
      const rechazo = await accion(id, ruta, conexion, cuerpo);
      expect([rechazo.estado, codigo(rechazo.cuerpo)], ruta).toEqual([409, 'TRANSICION_INVALIDA']);
    }
  });
});

describe('reabrir un hallazgo cerrado (RF-51)', () => {
  const reabrir = (id: string, conexion: Conexion, motivo?: string) =>
    entorno.peticion(
      'POST',
      `${BASE}/${id}/reabrir`,
      conexion,
      motivo === undefined ? {} : { motivo },
    );

  it('su dueño lo reabre: vuelve al área con el motivo y se reprograma la verificación', async () => {
    const id = await conEvidenciasEnviadas(auditor, 'alto');
    await accion(id, 'evidencias/validar', auditor);
    await accion(id, 'cierre/aprobar', jefatura);
    expect((await detalle(id)).verificacionPosterior).not.toBeNull();

    expect((await reabrir(id, auditor)).estado).toBe(400);
    expect((await reabrir(id, otroAuditor, 'Se cerró por error')).estado).toBe(403);
    expect((await reabrir(id, auditor, 'Se cerró por error')).estado).toBe(204);
    const reabierto = await detalle(id, area);
    expect(reabierto).toMatchObject({
      estado: 'en_curso',
      cerradoEl: null,
      verificacionPosterior: null,
      entregable: { estado: 'devuelto', notaDevolucion: 'Hallazgo reabierto: Se cerró por error' },
      acciones: { gestionarEvidencias: true },
    });
    expect(reabierto.eventos.at(-1)).toMatchObject({ tipo: 'reabierto' });
    expect(
      await prisma().bitacora.count({ where: { accion: 'hallazgo.reabierto', entidadId: id } }),
    ).toBe(1);

    // El ciclo se repite: el área envía, se valida y se vuelve a programar la verificación.
    await accion(id, 'evidencias/enviar', area);
    await accion(id, 'evidencias/validar', auditor);
    await accion(id, 'cierre/aprobar', jefatura);
    expect((await detalle(id)).verificacionPosterior).toMatchObject({ venceEl: '2027-09-06' });
  });

  it('no se reabre un hallazgo que no está completado ni uno ya verificado', async () => {
    const enCurso = await conEvidenciasEnviadas(auditor, 'medio');
    const rechazo = await reabrir(enCurso, auditor, 'x');
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);

    const id = await conEvidenciasEnviadas(auditor, 'alto');
    await accion(id, 'evidencias/validar', auditor);
    await accion(id, 'cierre/aprobar', jefatura);
    await prisma().verificacionPosterior.update({
      where: { hallazgoId: id },
      data: { resultado: 'confirmada' },
    });
    expect((await detalle(id)).acciones.reabrir).toBe(false);
    expect((await reabrir(id, auditor, 'x')).estado).toBe(409);
  });
});
