import 'reflect-metadata';
import {
  alertaDeHallazgo,
  esquemaRespuestaResumenHallazgo,
  type EstadoHallazgo,
  type RespuestaResumenHallazgo,
} from '@sigaud/shared';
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
let auditado: Conexion;
let admin: Conexion;
let cargoId: string;

const prisma = () => entorno.baseDatos.prisma;
const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

const datosDeHallazgo = (informeId: string, cambios: object = {}) => ({
  informeId,
  titulo: 'Conciliaciones sin revisar',
  condicion: 'Las conciliaciones bancarias de tres meses no tienen revisión.',
  criterio: 'Política de tesorería, art. 12',
  causaRaiz: 'No hay un responsable de la revisión',
  recomendacion: 'Asignar un revisor y documentar la revisión mensual',
  riesgo: 'alto',
  cargoId,
  entregable: 'Conciliaciones firmadas de los últimos tres meses',
  ...cambios,
});

async function crearInforme(conexion: Conexion): Promise<string> {
  const { estado, cuerpo } = await entorno.peticion('POST', '/api/v1/informes', conexion, {
    asunto: 'Informe para probar hallazgos',
    origen: 'INF',
  });
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return (cuerpo.datos as { id: string }).id;
}

const crear = (conexion: Conexion, informeId: string, cambios: object = {}) =>
  entorno.peticion('POST', BASE, conexion, datosDeHallazgo(informeId, cambios));

async function crearId(conexion: Conexion, informeId: string, cambios: object = {}) {
  const { estado, cuerpo } = await crear(conexion, informeId, cambios);
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return cuerpo.datos as { id: string; codigo: string };
}

async function detalle(id: string, conexion: Conexion = auditor) {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${id}`, conexion);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return cuerpo.datos as {
    titulo: string;
    riesgo: string;
    version: number;
    estado: string;
    entregable: { descripcion: string } | null;
    acciones: { editar: boolean; eliminar: boolean };
    eventos: { tipo: string }[];
  };
}

/** Lleva un informe de un Auditor hasta emitido (papel con visto bueno y reunión de cierre). */
async function emitir(informeId: string): Promise<void> {
  const subida = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeId}/papeles-trabajo`,
    auditor,
    {
      nombre: 'Muestra',
      url: 'https://horizonte.sharepoint.com/sites/auditoria/muestra.xlsx',
    },
  );
  expect(subida.estado).toBe(201);
  const detalleInforme = (await entorno.peticion('GET', `/api/v1/informes/${informeId}`, auditor))
    .cuerpo.datos as { papelesTrabajo: { id: string }[] };
  await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
  await entorno.peticion(
    'POST',
    `/api/v1/papeles-trabajo/${detalleInforme.papelesTrabajo[0]?.id ?? ''}/revisar`,
    jefatura,
  );
  await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  const emitido = await entorno.peticion(
    'POST',
    `/api/v1/informes/${informeId}/emitir`,
    jefatura,
    {},
  );
  expect(emitido.estado, JSON.stringify(emitido.cuerpo)).toBe(204);
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  otroAuditor = await entorno.ingresar('rparedes');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  auditado = await entorno.ingresar('crios');
  admin = await entorno.ingresar('admin');
  cargoId = (await prisma().cargo.findFirstOrThrow({ where: { eliminadoEn: null } })).id;
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('cargar un hallazgo (RF-40)', () => {
  it('lo carga el dueño del informe: código, entregable, evento y bitácora', async () => {
    const informeId = await crearInforme(auditor);
    const informe = (await entorno.peticion('GET', `/api/v1/informes/${informeId}`, auditor)).cuerpo
      .datos as { codigo: string };
    const primero = await crearId(auditor, informeId);
    const segundo = await crearId(auditor, informeId, { titulo: 'Otro hallazgo' });
    expect(primero.codigo).toBe(`${informe.codigo}-1`);
    expect(segundo.codigo).toBe(`${informe.codigo}-2`);

    const creado = await detalle(primero.id);
    expect(creado).toMatchObject({
      estado: 'esperando_respuesta',
      riesgo: 'alto',
      entregable: { descripcion: 'Conciliaciones firmadas de los últimos tres meses' },
      acciones: { editar: true, eliminar: true },
    });
    expect(creado.eventos.map((e) => e.tipo)).toEqual(['creado']);
    expect(
      await prisma().bitacora.count({
        where: { accion: 'hallazgo.creado', entidadId: primero.id },
      }),
    ).toBe(1);
    const fila = await prisma().hallazgo.findUniqueOrThrow({ where: { id: primero.id } });
    expect(fila).toMatchObject({ origen: 'INF', nombreLevantadoPor: expect.any(String) as string });
  });

  it('otro auditor, la Jefatura que no es dueña y los demás roles no lo cargan', async () => {
    const informeId = await crearInforme(auditor);
    for (const conexion of [otroAuditor, jefatura]) {
      const respuesta = await crear(conexion, informeId);
      expect([respuesta.estado, codigo(respuesta.cuerpo)]).toEqual([403, 'PROHIBIDO']);
    }
    for (const conexion of [gerencia, auditado, admin]) {
      expect((await crear(conexion, informeId)).estado).toBe(403);
    }
  });

  it('la Jefatura carga los hallazgos de sus propios informes', async () => {
    const informeId = await crearInforme(jefatura);
    expect((await crear(jefatura, informeId)).estado).toBe(201);
  });

  it('valida los datos, el informe y el área', async () => {
    const informeId = await crearInforme(auditor);
    expect((await crear(auditor, informeId, { titulo: '' })).estado).toBe(400);
    expect((await crear(auditor, informeId, { riesgo: 'crítico' })).estado).toBe(400);
    expect((await crear(auditor, informeId, { entregable: '' })).estado).toBe(400);
    const sinArea = await crear(auditor, informeId, {
      cargoId: '00000000-0000-4000-8000-000000000001',
    });
    expect(sinArea.cuerpo.error.campos).toMatchObject({ cargoId: 'NO_EXISTE' });
    const sinInforme = await crear(auditor, '00000000-0000-4000-8000-000000000002');
    expect(sinInforme.cuerpo.error.campos).toMatchObject({ informeId: 'NO_EXISTE' });
  });

  it('con el informe en revisión o emitido ya no se cargan hallazgos', async () => {
    const informeId = await crearInforme(auditor);
    await crearId(auditor, informeId);
    await emitir(informeId);
    const emitido = await crear(auditor, informeId);
    expect([emitido.estado, codigo(emitido.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);

    const enRevision = await crearInforme(auditor);
    await entorno.peticion('POST', `/api/v1/informes/${enRevision}/enviar-revision`, auditor, {});
    expect((await crear(auditor, enRevision)).estado).toBe(409);
  });
});

describe('editar y eliminar (RF-51)', () => {
  const editar = (id: string, conexion: Conexion, cuerpo: object) =>
    entorno.peticion('PATCH', `${BASE}/${id}`, conexion, cuerpo);

  it('el dueño edita antes de la emisión y queda el rastro de lo que cambió', async () => {
    const informeId = await crearInforme(auditor);
    const { id } = await crearId(auditor, informeId);
    const antes = await detalle(id);
    const respuesta = await editar(id, auditor, {
      titulo: 'Título corregido',
      riesgo: 'medio',
      entregable: 'Nuevo entregable',
      version: antes.version,
    });
    expect(respuesta.estado).toBe(204);
    const despues = await detalle(id);
    expect(despues).toMatchObject({
      titulo: 'Título corregido',
      riesgo: 'medio',
      entregable: { descripcion: 'Nuevo entregable' },
    });
    expect(despues.eventos.map((e) => e.tipo)).toEqual(['creado', 'editado']);
    const rastro = await prisma().bitacora.findFirst({
      where: { accion: 'hallazgo.actualizado', entidadId: id },
    });
    expect(rastro?.antes).toMatchObject({ titulo: 'Conciliaciones sin revisar', riesgo: 'alto' });
    expect(rastro?.despues).toMatchObject({ titulo: 'Título corregido', riesgo: 'medio' });
  });

  it('sin cambios reales no deja rastro; con una versión vieja responde CONFLICTO_VERSION', async () => {
    const informeId = await crearInforme(auditor);
    const { id } = await crearId(auditor, informeId);
    const { version } = await detalle(id);
    expect(
      (await editar(id, auditor, { titulo: 'Conciliaciones sin revisar', version })).estado,
    ).toBe(204);
    expect((await detalle(id)).eventos.map((e) => e.tipo)).toEqual(['creado']);

    expect((await editar(id, auditor, { titulo: 'Uno', version })).estado).toBe(204);
    const vieja = await editar(id, auditor, { titulo: 'Dos', version });
    expect([vieja.estado, codigo(vieja.cuerpo)]).toEqual([409, 'CONFLICTO_VERSION']);
  });

  it('solo su dueño lo modifica: otro auditor y la Jefatura no', async () => {
    const informeId = await crearInforme(auditor);
    const { id } = await crearId(auditor, informeId);
    const { version } = await detalle(id);
    for (const conexion of [otroAuditor, jefatura]) {
      expect((await editar(id, conexion, { titulo: 'Ajeno', version })).estado).toBe(403);
      expect(
        (await entorno.peticion('DELETE', `${BASE}/${id}`, conexion, { motivo: 'x' })).estado,
      ).toBe(403);
    }
    // Otro auditor ve el hallazgo pero no tiene las acciones.
    expect((await detalle(id, otroAuditor)).acciones).toMatchObject({
      editar: false,
      eliminar: false,
    });
  });

  it('eliminar exige el motivo, es lógico y el código no se reutiliza', async () => {
    const informeId = await crearInforme(auditor);
    const primero = await crearId(auditor, informeId);
    expect((await entorno.peticion('DELETE', `${BASE}/${primero.id}`, auditor, {})).estado).toBe(
      400,
    );
    expect(
      (
        await entorno.peticion('DELETE', `${BASE}/${primero.id}`, auditor, {
          motivo: 'Se cargó por error',
        })
      ).estado,
    ).toBe(204);
    expect((await entorno.peticion('GET', `${BASE}/${primero.id}`, auditor)).estado).toBe(404);
    const fila = await prisma().hallazgo.findUniqueOrThrow({ where: { id: primero.id } });
    expect(fila.eliminadoEn).not.toBeNull();
    const eventos = await prisma().eventoHallazgo.findMany({ where: { hallazgoId: primero.id } });
    expect(eventos.map((e) => e.tipo)).toEqual(['creado', 'eliminado']);
    expect(eventos[1]?.datos).toMatchObject({ motivo: 'Se cargó por error' });
    // El número que usó el eliminado no se vuelve a dar.
    const siguiente = await crearId(auditor, informeId);
    expect(siguiente.codigo.endsWith('-2')).toBe(true);
  });

  it('con el informe en revisión primero hay que retirar el envío', async () => {
    const informeId = await crearInforme(auditor);
    const { id } = await crearId(auditor, informeId);
    const { version } = await detalle(id);
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
    const rechazo = await editar(id, auditor, { titulo: 'Tarde', version });
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([409, 'TRANSICION_INVALIDA']);
  });

  it('con el informe emitido se modifica solo si el responsable no registró nada, y se le avisa', async () => {
    const titular = await prisma().titularCargo.findFirstOrThrow({
      where: { cargoId, hasta: null },
    });
    await prisma().usuario.update({
      where: { id: titular.usuarioId ?? '' },
      data: { correo: 'responsable@coac.test' },
    });
    const informeId = await crearInforme(auditor);
    const { id, codigo: codigoHallazgo } = await crearId(auditor, informeId);
    await emitir(informeId);
    const { version } = await detalle(id);

    const antesDeAvisos = await prisma().mensajeSalida.count();
    expect((await editar(id, auditor, { titulo: 'Corregido tras emitir', version })).estado).toBe(
      204,
    );
    const avisos = await prisma().mensajeSalida.findMany({
      where: { asunto: { contains: codigoHallazgo } },
    });
    expect(await prisma().mensajeSalida.count()).toBe(antesDeAvisos + 1);
    expect(avisos[0]?.destinatarios).toContain('responsable@coac.test');
    expect((await detalle(id)).eventos.at(-1)).toMatchObject({ tipo: 'editado' });

    // En cuanto el responsable actúa, ya no se toca.
    await prisma().hallazgo.update({ where: { id }, data: { estado: 'plan_por_aprobar_auditor' } });
    const rechazo = await editar(id, auditor, {
      titulo: 'Demasiado tarde',
      version: (await detalle(id)).version,
    });
    expect([rechazo.estado, codigo(rechazo.cuerpo)]).toEqual([422, 'HALLAZGO_CON_ACTIVIDAD']);
    const eliminar = await entorno.peticion('DELETE', `${BASE}/${id}`, auditor, { motivo: 'x' });
    expect([eliminar.estado, codigo(eliminar.cuerpo)]).toEqual([422, 'HALLAZGO_CON_ACTIVIDAD']);
  });
});

describe('lista, alertas y exportación (RF-50, RF-53)', () => {
  async function todos(conexion: Conexion, consulta = ''): Promise<RespuestaResumenHallazgo[]> {
    const { cuerpo } = await entorno.peticion(
      'GET',
      `${BASE}?tamanoPagina=100${consulta}`,
      conexion,
    );
    return (cuerpo.datos as unknown[]).map((fila) => esquemaRespuestaResumenHallazgo.parse(fila));
  }

  it('cada fila trae su alerta, calculada con la fecha de negocio y los días de aviso', async () => {
    const filas = await todos(jefatura);
    expect(filas.length).toBeGreaterThan(10);
    const { diasPorVencer } = await prisma().configuracionAuditoria.findUniqueOrThrow({
      where: { id: 1 },
    });
    for (const fila of filas) {
      expect(fila.alerta, fila.codigo).toBe(
        alertaDeHallazgo(fila.estado, fila.fechaCompromiso, '2027-03-10', diasPorVencer),
      );
    }
    expect(new Set(filas.map((f) => f.alerta))).toEqual(
      new Set(['sin_plan', 'en_plazo', 'por_vencer', 'vencido', 'cerrado', null]),
    );
  });

  it.each(['sin_plan', 'en_plazo', 'por_vencer', 'vencido', 'cerrado'] as const)(
    'el filtro alerta=%s devuelve exactamente los hallazgos con esa alerta',
    async (alerta) => {
      const todas = await todos(jefatura);
      const esperados = todas.filter((fila) => fila.alerta === alerta).map((fila) => fila.codigo);
      expect(esperados.length).toBeGreaterThan(0);
      const filtrados = (await todos(jefatura, `&alerta=${alerta}`)).map((fila) => fila.codigo);
      expect(filtrados.sort()).toEqual(esperados.sort());
    },
  );

  it('la alerta se combina con el filtro por estado y por riesgo', async () => {
    const filas = await todos(jefatura, '&alerta=cerrado&estado=completado');
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.estado === ('completado' as EstadoHallazgo))).toBe(true);
    expect(await todos(jefatura, '&alerta=sin_plan&estado=completado')).toEqual([]);
    const altos = await todos(jefatura, '&alerta=cerrado&riesgo=alto');
    expect(altos.every((f) => f.riesgo === 'alto')).toBe(true);
  });

  it('rechaza una alerta que no existe', async () => {
    expect((await entorno.peticion('GET', `${BASE}?alerta=inventada`, jefatura)).estado).toBe(400);
  });

  it('exporta lo filtrado en CSV para Excel, respetando el alcance', async () => {
    const respuesta = await entorno.peticionCruda(
      'GET',
      `${BASE}?formato=csv&alerta=vencido&riesgo=alto`,
      jefatura,
    );
    expect(respuesta.estado).toBe(200);
    expect(String(respuesta.cabeceras['content-type'])).toContain('text/csv');
    expect(String(respuesta.cabeceras['content-disposition'])).toContain('hallazgos.csv');
    const texto = respuesta.cuerpo.toString('utf-8');
    expect(texto.startsWith(String.fromCodePoint(0xfeff))).toBe(true);
    const lineas = texto.trim().split('\r\n');
    expect(lineas[0]).toContain('"Código","Informe","Origen"');
    const esperados = (await todos(jefatura, '&alerta=vencido&riesgo=alto')).length;
    expect(lineas.length - 1).toBe(esperados);

    // El auditado solo exporta lo de su área.
    const propio = await entorno.peticionCruda('GET', `${BASE}?formato=csv`, auditado);
    const filasPropias = propio.cuerpo.toString('utf-8').trim().split('\r\n').length - 1;
    expect(filasPropias).toBe((await todos(auditado)).length);
    expect(filasPropias).toBeLessThan((await todos(jefatura)).length);
    expect((await entorno.peticionCruda('GET', `${BASE}?formato=csv`, admin)).estado).toBe(403);
  });

  it('las acciones de la lista solo aparecen para el dueño, y no en hallazgos con actividad', async () => {
    const filas = await todos(auditor);
    const conAcciones = filas.filter((f) => f.acciones.editar);
    for (const fila of conAcciones) {
      const real = await prisma().hallazgo.findUniqueOrThrow({
        where: { id: fila.id },
        include: { informe: true },
      });
      expect(real.levantadoPor).not.toBeNull();
      expect(
        real.informe.estado === 'borrador' ||
          real.informe.estado === 'devuelto' ||
          (real.informe.estado === 'emitido' && real.estado === 'esperando_respuesta'),
        fila.codigo,
      ).toBe(true);
    }
    expect((await todos(gerencia)).every((f) => !f.acciones.editar && !f.acciones.eliminar)).toBe(
      true,
    );
  });
});
