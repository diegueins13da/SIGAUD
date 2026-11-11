import 'reflect-metadata';
import {
  esquemaRespuestaActividad,
  esquemaRespuestaAgregarDesdeCatalogo,
  esquemaRespuestaCatalogoNormativo,
  esquemaRespuestaPrioridad,
  type RespuestaActividad,
  type RespuestaCatalogoNormativo,
} from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/planes';
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';
let entorno: EntornoHttp;
let jefatura: Conexion;
let auditor: Conexion;

const prisma = () => entorno.baseDatos.prisma;
const codigoError = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

async function crearPlanEnBlanco(anio: number): Promise<void> {
  const { estado } = await entorno.peticion('POST', BASE, jefatura, { anio, origen: 'en_blanco' });
  expect(estado).toBe(201);
}
async function actividadesDe(anio: number, conexion = jefatura): Promise<RespuestaActividad[]> {
  const { estado, cuerpo } = await entorno.peticion(
    'GET',
    `${BASE}/${String(anio)}/actividades`,
    conexion,
  );
  expect(estado).toBe(200);
  return (cuerpo.datos as unknown[]).map((actividad) => esquemaRespuestaActividad.parse(actividad));
}
async function catalogoDe(anio: number): Promise<RespuestaCatalogoNormativo[]> {
  const { cuerpo } = await entorno.peticion(
    'GET',
    `${BASE}/${String(anio)}/catalogo-normativo`,
    jefatura,
  );
  return (cuerpo.datos as unknown[]).map((item) => esquemaRespuestaCatalogoNormativo.parse(item));
}
/** Crea una actividad por la API y devuelve su id. */
async function crearActividad(
  anio: number,
  cuerpo: Record<string, unknown>,
  conexion = jefatura,
): Promise<string> {
  const respuesta = await entorno.peticion(
    'POST',
    `${BASE}/${String(anio)}/actividades`,
    conexion,
    cuerpo,
  );
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return (respuesta.cuerpo.datos as { id: string }).id;
}
async function integrante(codigo: string): Promise<string> {
  return (await prisma().integranteEquipoAuditoria.findUniqueOrThrow({ where: { codigo } })).id;
}
async function historialDe(anio: number) {
  const plan = await prisma().planAuditoria.findFirstOrThrow({
    where: { anio, eliminadoEn: null },
  });
  return prisma().cambioPlan.findMany({
    where: { planId: plan.id },
    orderBy: [{ ocurridoEn: 'asc' }, { objeto: 'asc' }],
  });
}
const actividadPorId = async (anio: number, id: string) => {
  const encontrada = (await actividadesDe(anio)).find((actividad) => actividad.id === id);
  if (!encontrada) throw new Error('La actividad no está en la lista');
  return encontrada;
};

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  await crearPlanEnBlanco(2031);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso', () => {
  it('Auditor y Jefatura leen y editan; Gerencia no ve un borrador; Auditado y Administrador no entran', async () => {
    expect((await actividadesDe(2027, auditor)).length).toBeGreaterThan(10);

    const gerencia = await entorno.ingresar('gerencia');
    for (const ruta of ['2027/actividades', '2027/catalogo-normativo']) {
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, gerencia)).estado, ruta).toBe(404);
    }
    for (const usuario of ['crios', 'admin']) {
      const conexion = await entorno.ingresar(usuario);
      expect((await entorno.peticion('GET', `${BASE}/2027/actividades`, conexion)).estado).toBe(
        403,
      );
      expect(
        (
          await entorno.peticion('POST', `${BASE}/2027/actividades`, conexion, {
            nombre: 'Prueba',
            tipo: 'continua',
          })
        ).estado,
      ).toBe(403);
    }
  });

  it('sin sesión no se entra', async () => {
    const respuesta = await entorno.peticion('GET', `${BASE}/2027/actividades`, nuevaConexion());
    expect(respuesta.estado).toBe(401);
  });
});

describe('lectura del plan 2027 de la demostración', () => {
  it('entrega las actividades con sus meses, su periodo y las horas por persona', async () => {
    const actividades = await actividadesDe(2027);
    expect(actividades.map((a) => a.codigo)).toEqual([...actividades.map((a) => a.codigo)].sort());
    const normativa = actividades.find((a) => a.codigo === 'N1');
    expect(normativa).toMatchObject({
      tipo: 'normativa',
      estado: 'planificada',
      codigoUnidad: null,
      meses: [1, 2, 7],
      textoPeriodo: 'Ene–feb y jul',
    });
    expect(normativa?.totalHoras).toBe(
      normativa?.horas.reduce((suma, registro) => suma + registro.horas, 0),
    );
    expect(normativa?.horas.length).toBeGreaterThan(0);
  });

  it('el catálogo normativo marca las que ya están en el plan', async () => {
    const catalogo = await catalogoDe(2027);
    expect(catalogo.map((item) => item.nombre)).toEqual([
      'Conducta de mercado',
      'Plan de recuperación',
      'Prevención de lavado de activos',
      'Revisión de EE. FF. para la SEPS',
    ]);
    const conducta = catalogo.find((item) => item.nombre === 'Conducta de mercado');
    expect(conducta).toMatchObject({
      periodicidad: 'Semestral',
      mesesSugeridos: [6, 12],
      periodoReconocido: true,
      horasSugeridas: 200,
      yaEnPlan: 'N3',
    });
    const calendario = catalogo.find((item) => item.nombre === 'Plan de recuperación');
    expect(calendario).toMatchObject({ mesesSugeridos: [], periodoReconocido: false });
  });
});

describe('crear una actividad', () => {
  it('rechaza lo que no cumple las reglas del dominio, con el campo señalado', async () => {
    const sinUnidad = await entorno.peticion('POST', `${BASE}/2031/actividades`, jefatura, {
      nombre: 'Auditoría sin unidad',
      tipo: 'basada_en_riesgo',
    });
    expect(sinUnidad.estado).toBe(400);
    expect(sinUnidad.cuerpo.error.campos).toMatchObject({ codigoUnidad: 'REQUERIDO' });

    const sinSolicitante = await entorno.peticion('POST', `${BASE}/2031/actividades`, jefatura, {
      nombre: 'Pedida por la dirección',
      tipo: 'solicitud_direccion',
    });
    expect(sinSolicitante.cuerpo.error.campos).toMatchObject({ solicitadaPor: 'REQUERIDO' });

    const solicitanteSinSolicitud = await entorno.peticion(
      'POST',
      `${BASE}/2031/actividades`,
      jefatura,
      { nombre: 'Normativa con solicitante', tipo: 'normativa', solicitadaPor: 'Gerencia' },
    );
    expect(solicitanteSinSolicitud.estado).toBe(400);
    expect(solicitanteSinSolicitud.cuerpo.error.campos).toMatchObject({
      solicitadaPor: 'NO_APLICA',
    });

    const unidadFalsa = await entorno.peticion('POST', `${BASE}/2031/actividades`, jefatura, {
      nombre: 'Unidad que no existe',
      tipo: 'continua',
      codigoUnidad: 'ZZ9',
    });
    expect(unidadFalsa.cuerpo.error.campos).toMatchObject({ codigoUnidad: 'NO_EXISTE' });

    const personaFalsa = await entorno.peticion('POST', `${BASE}/2031/actividades`, jefatura, {
      nombre: 'Con una persona que no existe',
      tipo: 'continua',
      horas: [{ integranteId: ID_INEXISTENTE, horas: 10 }],
    });
    expect(personaFalsa.cuerpo.error.campos).toMatchObject({ horas: 'NO_EXISTE' });

    const a1 = await integrante('A1');
    const repetida = await entorno.peticion('POST', `${BASE}/2031/actividades`, jefatura, {
      nombre: 'Persona repetida',
      tipo: 'continua',
      horas: [
        { integranteId: a1, horas: 10 },
        { integranteId: a1, horas: 20 },
      ],
    });
    expect(repetida.cuerpo.error.campos).toMatchObject({ horas: 'REPETIDO' });

    const mesFuera = await entorno.peticion('POST', `${BASE}/2031/actividades`, jefatura, {
      nombre: 'Mes fuera de rango',
      tipo: 'continua',
      meses: [13],
    });
    expect(mesFuera.estado).toBe(400);
    expect(await actividadesDe(2031)).toHaveLength(0);
  });

  it('asigna el código de la unidad y, si ya se usó, el del tipo; guarda meses, horas y solicitud', async () => {
    const a1 = await integrante('A1');
    const ids = {
      riesgo: await crearActividad(2031, {
        nombre: 'Auditoría de crédito',
        objetivo: 'Revisar la originación',
        tipo: 'basada_en_riesgo',
        codigoUnidad: 'U1',
        meses: [5, 3, 4, 4],
        textoPeriodo: 'Mar–may',
        horas: [{ integranteId: a1, horas: 120 }],
      }),
      segunda: await crearActividad(2031, {
        nombre: 'Seguimiento de crédito',
        tipo: 'basada_en_riesgo',
        codigoUnidad: 'U1',
      }),
      normativa: await crearActividad(2031, { nombre: 'Informe a la SEPS', tipo: 'normativa' }),
      solicitud: await crearActividad(2031, {
        nombre: 'Revisión pedida por Gerencia',
        tipo: 'solicitud_direccion',
        solicitadaPor: 'Gerencia General',
        fechaSolicitud: '2026-10-15',
        meses: [9],
      }),
    };

    const actividades = await actividadesDe(2031);
    expect(actividades.map((a) => a.codigo)).toEqual(['A1', 'N1', 'S1', 'U1']);
    const riesgo = actividades.find((a) => a.id === ids.riesgo);
    expect(riesgo).toMatchObject({
      codigo: 'U1',
      meses: [3, 4, 5],
      textoPeriodo: 'Mar–may',
      estado: 'planificada',
      noPlanificada: false,
      totalHoras: 120,
      horas: [{ codigo: 'A1', horas: 120 }],
      version: 1,
    });
    expect(actividades.find((a) => a.id === ids.solicitud)).toMatchObject({
      codigo: 'S1',
      solicitadaPor: 'Gerencia General',
      fechaSolicitud: '2026-10-15',
    });
  });

  it('deja el rastro en el historial del plan y en la bitácora', async () => {
    const historial = await historialDe(2031);
    const creadas = historial.filter((cambio) => cambio.accion === 'actividad.creada');
    expect(creadas.map((cambio) => cambio.objeto).sort()).toEqual([
      'Actividad A1',
      'Actividad N1',
      'Actividad S1',
      'Actividad U1',
    ]);
    expect(creadas.every((cambio) => cambio.faseBorrador)).toBe(true);
    const u1 = creadas.find((cambio) => cambio.objeto === 'Actividad U1');
    expect(u1?.despues).toBe('Auditoría de crédito · Mar–may');
    expect(u1?.nombreActor).toBe('Paola Vega');
    const bitacora = await prisma().bitacora.count({ where: { accion: 'actividad.creada' } });
    expect(bitacora).toBeGreaterThanOrEqual(4);
  });

  it('una actividad nueva para una unidad quita a esa unidad de «sin actividad» en la prioridad (RF-25)', async () => {
    const { cuerpo } = await entorno.peticion('GET', `${BASE}/2031/prioridad`, jefatura);
    const prioridad = esquemaRespuestaPrioridad.parse(cuerpo.datos);
    const pendiente = prioridad.sinActividad[0];
    if (!pendiente) throw new Error('La prueba espera una unidad obligatoria sin actividad');
    await crearActividad(2031, {
      nombre: 'Cubre el riesgo pendiente',
      tipo: 'basada_en_riesgo',
      codigoUnidad: pendiente.codigo,
      meses: [10],
    });
    const despues = esquemaRespuestaPrioridad.parse(
      (await entorno.peticion('GET', `${BASE}/2031/prioridad`, jefatura)).cuerpo.datos,
    );
    expect(despues.sinActividad.map((u) => u.codigo)).not.toContain(pendiente.codigo);
  });

  it('el Auditor también crea actividades en un borrador', async () => {
    const id = await crearActividad(
      2031,
      { nombre: 'Trabajo del auditor', tipo: 'continua', meses: [1, 2, 3] },
      auditor,
    );
    expect((await actividadPorId(2031, id)).tipo).toBe('continua');
  });
});

describe('editar una actividad', () => {
  let id: string;
  beforeAll(async () => {
    id = await crearActividad(2031, {
      nombre: 'Auditoría de tesorería',
      tipo: 'basada_en_riesgo',
      codigoUnidad: 'U2',
      meses: [3],
    });
  });

  it('cambia los campos, reemplaza las horas, sube la versión y escribe una fila por campo', async () => {
    const antes = await actividadPorId(2031, id);
    const a1 = await integrante('A1');
    const a2 = await integrante('A2');
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2031/actividades/${id}`, jefatura, {
      version: antes.version,
      nombre: 'Auditoría de tesorería y liquidez',
      meses: [6, 7],
      horas: [
        { integranteId: a1, horas: 60 },
        { integranteId: a2, horas: 40 },
      ],
    });
    expect(respuesta.estado).toBe(204);

    const despues = await actividadPorId(2031, id);
    expect(despues).toMatchObject({
      nombre: 'Auditoría de tesorería y liquidez',
      meses: [6, 7],
      totalHoras: 100,
      version: antes.version + 1,
    });
    expect(despues.horas.map((h) => h.codigo)).toEqual(['A1', 'A2']);

    const filas = (await historialDe(2031)).filter(
      (cambio) =>
        cambio.accion === 'actividad.modificada' && cambio.objeto.includes(despues.codigo),
    );
    const porCampo = Object.fromEntries(filas.map((cambio) => [cambio.objeto, cambio]));
    expect(porCampo[`Actividad ${despues.codigo} · nombre`]).toMatchObject({
      antes: 'Auditoría de tesorería',
      despues: 'Auditoría de tesorería y liquidez',
    });
    expect(porCampo[`Actividad ${despues.codigo} · meses`]).toMatchObject({
      antes: 'Mar',
      despues: 'Jun–jul',
    });
    expect(porCampo[`Actividad ${despues.codigo} · horas`]).toMatchObject({
      antes: '—',
      despues: 'A1 60 h · A2 40 h',
    });
  });

  it('un cambio que no cambia nada no sube la versión ni escribe historial', async () => {
    const antes = await actividadPorId(2031, id);
    const filasAntes = (await historialDe(2031)).length;
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2031/actividades/${id}`, jefatura, {
      version: antes.version,
      nombre: antes.nombre,
      meses: antes.meses,
    });
    expect(respuesta.estado).toBe(204);
    expect((await actividadPorId(2031, id)).version).toBe(antes.version);
    expect((await historialDe(2031)).length).toBe(filasAntes);
  });

  it('una versión vencida responde CONFLICTO_VERSION y no cambia nada', async () => {
    const actual = await actividadPorId(2031, id);
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2031/actividades/${id}`, jefatura, {
      version: actual.version - 1,
      nombre: 'Cambio con datos viejos',
    });
    expect(respuesta.estado).toBe(409);
    expect(codigoError(respuesta.cuerpo)).toBe('CONFLICTO_VERSION');
    expect((await actividadPorId(2031, id)).nombre).toBe(actual.nombre);
  });

  it('exige que el resultado siga siendo válido: pasar a solicitud sin solicitante se rechaza', async () => {
    const actual = await actividadPorId(2031, id);
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2031/actividades/${id}`, jefatura, {
      version: actual.version,
      tipo: 'solicitud_direccion',
    });
    expect(respuesta.estado).toBe(400);
    expect(respuesta.cuerpo.error.campos).toMatchObject({ solicitadaPor: 'REQUERIDO' });

    const conSolicitante = await entorno.peticion(
      'PATCH',
      `${BASE}/2031/actividades/${id}`,
      jefatura,
      {
        version: actual.version,
        tipo: 'solicitud_direccion',
        solicitadaPor: 'Consejo de Administración',
      },
    );
    expect(conSolicitante.estado).toBe(204);
    const solicitud = await actividadPorId(2031, id);
    expect(solicitud).toMatchObject({
      tipo: 'solicitud_direccion',
      solicitadaPor: 'Consejo de Administración',
    });

    // Al volver a otro tipo, los datos de la solicitud se limpian.
    await entorno.peticion('PATCH', `${BASE}/2031/actividades/${id}`, jefatura, {
      version: solicitud.version,
      tipo: 'normativa',
    });
    expect(await actividadPorId(2031, id)).toMatchObject({
      tipo: 'normativa',
      solicitadaPor: null,
      fechaSolicitud: null,
    });
  });

  it('una actividad que no existe es 404; sin ningún campo es 400', async () => {
    const inexistente = await entorno.peticion(
      'PATCH',
      `${BASE}/2031/actividades/${ID_INEXISTENTE}`,
      jefatura,
      { version: 1, nombre: 'Algo' },
    );
    expect(inexistente.estado).toBe(404);
    const vacio = await entorno.peticion('PATCH', `${BASE}/2031/actividades/${id}`, jefatura, {
      version: 1,
    });
    expect(vacio.estado).toBe(400);
  });
});

describe('cronograma: un mes por clic', () => {
  it('marca y desmarca meses, escribe el historial y respeta la versión', async () => {
    const id = await crearActividad(2031, {
      nombre: 'Trabajo para el cronograma',
      tipo: 'continua',
      meses: [3, 4, 5],
    });
    const url = `${BASE}/2031/actividades/${id}/meses`;
    const inicial = await actividadPorId(2031, id);

    expect(
      (
        await entorno.peticion('POST', url, jefatura, {
          mes: 6,
          activo: true,
          version: inicial.version,
        })
      ).estado,
    ).toBe(204);
    const conJunio = await actividadPorId(2031, id);
    expect(conJunio).toMatchObject({ meses: [3, 4, 5, 6], version: inicial.version + 1 });

    // Con la versión anterior es un conflicto.
    const vencida = await entorno.peticion('POST', url, jefatura, {
      mes: 7,
      activo: true,
      version: inicial.version,
    });
    expect(vencida.estado).toBe(409);

    expect(
      (
        await entorno.peticion('POST', url, jefatura, {
          mes: 3,
          activo: false,
          version: conJunio.version,
        })
      ).estado,
    ).toBe(204);
    expect((await actividadPorId(2031, id)).meses).toEqual([4, 5, 6]);

    const filas = (await historialDe(2031)).filter(
      (cambio) =>
        cambio.accion === 'actividad.modificada' &&
        cambio.objeto === `Actividad ${inicial.codigo} · meses`,
    );
    expect(filas.map((fila) => [fila.antes, fila.despues])).toEqual([
      ['Mar–may', 'Mar–jun'],
      ['Mar–jun', 'Abr–jun'],
    ]);
  });

  it('marcar un mes ya marcado no cambia nada', async () => {
    const id = await crearActividad(2031, { nombre: 'Mes repetido', tipo: 'continua', meses: [2] });
    const actual = await actividadPorId(2031, id);
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/2031/actividades/${id}/meses`,
      jefatura,
      {
        mes: 2,
        activo: true,
        version: actual.version,
      },
    );
    expect(respuesta.estado).toBe(204);
    expect((await actividadPorId(2031, id)).version).toBe(actual.version);
  });

  it('un mes fuera de 1 a 12 es 400', async () => {
    const [primera] = await actividadesDe(2031);
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/2031/actividades/${primera?.id ?? ID_INEXISTENTE}/meses`,
      jefatura,
      { mes: 0, activo: true, version: 1 },
    );
    expect(respuesta.estado).toBe(400);
  });
});

describe('eliminar una actividad', () => {
  it('es un borrado lógico con motivo: sale de la lista, deja historial y no libera el código', async () => {
    const id = await crearActividad(2031, { nombre: 'Se va a eliminar', tipo: 'normativa' });
    const antes = await actividadPorId(2031, id);
    const respuesta = await entorno.peticion('DELETE', `${BASE}/2031/actividades/${id}`, jefatura, {
      motivo: 'Duplicada con otra',
    });
    expect(respuesta.estado).toBe(204);
    expect((await actividadesDe(2031)).map((a) => a.id)).not.toContain(id);

    const fila = await prisma().actividadPlan.findUniqueOrThrow({ where: { id } });
    expect(fila.eliminadoEn).not.toBeNull();
    const historial = (await historialDe(2031)).find(
      (cambio) =>
        cambio.accion === 'actividad.eliminada' && cambio.objeto === `Actividad ${antes.codigo}`,
    );
    expect(historial).toMatchObject({ motivo: 'Duplicada con otra' });

    // El código queda reservado: la siguiente normativa no lo reutiliza.
    const siguiente = await crearActividad(2031, { nombre: 'La que sigue', tipo: 'normativa' });
    expect((await actividadPorId(2031, siguiente)).codigo).not.toBe(antes.codigo);

    expect(
      (await entorno.peticion('DELETE', `${BASE}/2031/actividades/${id}`, jefatura)).estado,
    ).toBe(404);
  });

  it('se puede eliminar sin escribir motivo', async () => {
    const id = await crearActividad(2031, { nombre: 'Sin motivo', tipo: 'continua' });
    expect(
      (await entorno.peticion('DELETE', `${BASE}/2031/actividades/${id}`, jefatura)).estado,
    ).toBe(204);
  });
});

describe('agregar desde el catálogo normativo (RF-21)', () => {
  it('agrega las elegidas con sus meses, su periodo y las horas sugeridas para su responsable', async () => {
    await crearPlanEnBlanco(2032);
    const catalogo = await catalogoDe(2032);
    expect(catalogo.every((item) => item.yaEnPlan === null)).toBe(true);

    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/2032/actividades/desde-catalogo`,
      jefatura,
      {
        actividadesNormativasIds: catalogo.map((item) => item.id),
      },
    );
    expect(respuesta.estado).toBe(200);
    const resultado = esquemaRespuestaAgregarDesdeCatalogo.parse(respuesta.cuerpo.datos);
    expect(resultado.agregadas).toEqual(['N1', 'N2', 'N3', 'N4']);
    expect(resultado.omitidas).toEqual([]);

    const actividades = await actividadesDe(2032);
    const porNombre = (nombre: string) => actividades.find((a) => a.nombre === nombre);
    expect(porNombre('Conducta de mercado')).toMatchObject({
      tipo: 'normativa',
      codigoUnidad: null,
      meses: [6, 12],
      textoPeriodo: 'Semestral',
      totalHoras: 200,
      horas: [{ codigo: 'A2', horas: 200 }],
    });
    expect(porNombre('Prevención de lavado de activos')).toMatchObject({
      meses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      totalHoras: 500,
    });
    // Sin meses reconocibles queda sin marcar, con el texto tal cual, para que se marque a mano.
    expect(porNombre('Plan de recuperación')).toMatchObject({
      meses: [],
      textoPeriodo: 'Según calendario SEPS',
    });
    expect(actividades.every((a) => a.actividadNormativaId !== null)).toBe(true);

    const historial = (await historialDe(2032)).filter((c) => c.accion === 'actividad.creada');
    expect(historial).toHaveLength(4);
    expect(historial.every((c) => c.despues?.includes('catálogo normativo'))).toBe(true);
  });

  it('las que ya están en el plan no se repiten y se informan como omitidas', async () => {
    const catalogo = await catalogoDe(2032);
    expect(catalogo.every((item) => item.yaEnPlan !== null)).toBe(true);
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/2032/actividades/desde-catalogo`,
      jefatura,
      {
        actividadesNormativasIds: catalogo.map((item) => item.id),
      },
    );
    expect(respuesta.estado).toBe(200);
    const resultado = esquemaRespuestaAgregarDesdeCatalogo.parse(respuesta.cuerpo.datos);
    expect(resultado.agregadas).toEqual([]);
    expect([...resultado.omitidas].sort()).toEqual(catalogo.map((item) => item.id).sort());
    expect(await actividadesDe(2032)).toHaveLength(4);
  });

  it('al eliminar la actividad, el ítem del catálogo vuelve a poder agregarse', async () => {
    const [primera] = await actividadesDe(2032);
    if (!primera?.actividadNormativaId) throw new Error('Se esperaba una actividad del catálogo');
    await entorno.peticion('DELETE', `${BASE}/2032/actividades/${primera.id}`, jefatura);
    const item = (await catalogoDe(2032)).find((c) => c.id === primera.actividadNormativaId);
    expect(item?.yaEnPlan).toBeNull();
    const respuesta = await entorno.peticion(
      'POST',
      `${BASE}/2032/actividades/desde-catalogo`,
      jefatura,
      {
        actividadesNormativasIds: [primera.actividadNormativaId],
      },
    );
    expect(
      esquemaRespuestaAgregarDesdeCatalogo.parse(respuesta.cuerpo.datos).agregadas,
    ).toHaveLength(1);
  });

  it('un identificador que no es del catálogo, o una lista vacía, se rechazan', async () => {
    const inexistente = await entorno.peticion(
      'POST',
      `${BASE}/2032/actividades/desde-catalogo`,
      jefatura,
      {
        actividadesNormativasIds: [ID_INEXISTENTE],
      },
    );
    expect(inexistente.estado).toBe(400);
    expect(inexistente.cuerpo.error.campos).toMatchObject({
      actividadesNormativasIds: 'NO_EXISTE',
    });
    const vacia = await entorno.peticion(
      'POST',
      `${BASE}/2032/actividades/desde-catalogo`,
      jefatura,
      {
        actividadesNormativasIds: [],
      },
    );
    expect(vacia.estado).toBe(400);
  });

  it('una copia del plan conserva de qué ítem del catálogo viene cada actividad', async () => {
    const respuesta = await entorno.peticion('POST', BASE, jefatura, {
      anio: 2033,
      origen: 'copia',
      copiarDesdeAnio: 2032,
    });
    expect(respuesta.estado).toBe(201);
    const copiadas = await actividadesDe(2033);
    expect(copiadas).toHaveLength(4);
    expect(copiadas.every((a) => a.actividadNormativaId !== null)).toBe(true);
  });
});

describe('plan aprobado o enviado: no se edita directamente', () => {
  it('toda escritura responde PLAN_BLOQUEADO; la lectura sigue funcionando', async () => {
    // El plan 2026 de la demostración está enviado.
    const [actividad] = await actividadesDe(2026);
    if (!actividad) throw new Error('El plan 2026 debe tener actividades');
    const url = `${BASE}/2026/actividades`;
    const intentos: ['POST' | 'PATCH' | 'DELETE', string, object | undefined][] = [
      ['POST', url, { nombre: 'Nueva en plan enviado', tipo: 'continua' }],
      ['PATCH', `${url}/${actividad.id}`, { version: actividad.version, nombre: 'Cambio directo' }],
      [
        'POST',
        `${url}/${actividad.id}/meses`,
        { mes: 1, activo: true, version: actividad.version },
      ],
      ['DELETE', `${url}/${actividad.id}`, undefined],
      [
        'POST',
        `${url}/desde-catalogo`,
        { actividadesNormativasIds: [(await catalogoDe(2026))[0]?.id] },
      ],
    ];
    for (const [metodo, ruta, cuerpo] of intentos) {
      const respuesta = await entorno.peticion(metodo, ruta, jefatura, cuerpo);
      expect(respuesta.estado, `${metodo} ${ruta}`).toBe(422);
      expect(codigoError(respuesta.cuerpo), `${metodo} ${ruta}`).toBe('PLAN_BLOQUEADO');
    }
    expect(await actividadPorId(2026, actividad.id)).toEqual(actividad);
  });
});
