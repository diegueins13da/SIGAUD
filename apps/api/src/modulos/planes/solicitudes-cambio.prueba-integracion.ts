import 'reflect-metadata';
import {
  esquemaRespuestaActividad,
  esquemaRespuestaCapacidad,
  esquemaRespuestaSolicitudCambio,
  type RespuestaActividad,
  type RespuestaSolicitudCambio,
} from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NOMBRE_COOKIE_SESION } from '../autenticacion/sesiones.servicio.js';
import {
  ORIGEN_PERMITIDO,
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/planes';
const ANIO = 2033;
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;
let auditor: Conexion;

const prisma = () => entorno.baseDatos.prisma;
const codigoError = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;

async function actividadesDe(anio = ANIO): Promise<RespuestaActividad[]> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(anio)}/actividades`, jefatura);
  return (cuerpo.datos as unknown[]).map((a) => esquemaRespuestaActividad.parse(a));
}
const actividadPorCodigo = async (codigo: string) => {
  const encontrada = (await actividadesDe()).find((a) => a.codigo === codigo);
  if (!encontrada) throw new Error(`No está la actividad ${codigo}`);
  return encontrada;
};
async function solicitudes(estado?: string): Promise<RespuestaSolicitudCambio[]> {
  const consulta = estado ? `?estado=${estado}` : '';
  const { cuerpo } = await entorno.peticion(
    'GET',
    `${BASE}/${String(ANIO)}/solicitudes-cambio${consulta}`,
    jefatura,
  );
  return (cuerpo.datos as unknown[]).map((s) => esquemaRespuestaSolicitudCambio.parse(s));
}
async function pedir(cuerpo: object, conexion = auditor) {
  return entorno.peticion('POST', `${BASE}/${String(ANIO)}/solicitudes-cambio`, conexion, cuerpo);
}
async function pedirOk(
  cuerpo: object,
  conexion = auditor,
): Promise<{ id: string; estado: string }> {
  const respuesta = await pedir(cuerpo, conexion);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return respuesta.cuerpo.datos as { id: string; estado: string };
}
const resolver = (
  id: string,
  accion: 'aprobar' | 'rechazar',
  conexion = jefatura,
  cuerpo?: object,
) =>
  entorno.peticion(
    'POST',
    `${BASE}/${String(ANIO)}/solicitudes-cambio/${id}/${accion}`,
    conexion,
    cuerpo,
  );
async function historial() {
  const plan = await prisma().planAuditoria.findFirstOrThrow({
    where: { anio: ANIO, eliminadoEn: null },
  });
  return prisma().cambioPlan.findMany({
    where: { planId: plan.id },
    orderBy: [{ ocurridoEn: 'asc' }, { secuencia: 'asc' }],
  });
}
async function horasAsignadas(): Promise<number> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(ANIO)}/capacidad`, jefatura);
  return esquemaRespuestaCapacidad.parse(cuerpo.datos).totalAsignado;
}
async function crearActividad(cuerpo: object): Promise<string> {
  const respuesta = await entorno.peticion(
    'POST',
    `${BASE}/${String(ANIO)}/actividades`,
    jefatura,
    cuerpo,
  );
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return (respuesta.cuerpo.datos as { id: string }).id;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  expect(
    (await entorno.peticion('POST', BASE, jefatura, { anio: ANIO, origen: 'en_blanco' })).estado,
  ).toBe(201);
  const a1 = (
    await prisma().integranteEquipoAuditoria.findUniqueOrThrow({ where: { codigo: 'A1' } })
  ).id;
  await crearActividad({
    nombre: 'Auditoría de crédito',
    tipo: 'basada_en_riesgo',
    codigoUnidad: 'U1',
    meses: [3, 4, 5],
    horas: [{ integranteId: a1, horas: 100 }],
  });
  await crearActividad({ nombre: 'Informe a la SEPS', tipo: 'normativa', meses: [1, 2] });
  await crearActividad({ nombre: 'Revisión de tesorería', tipo: 'continua', meses: [9] });
  await crearActividad({ nombre: 'Revisión de captaciones', tipo: 'continua', meses: [6] });
  // Se aprueba el plan directamente: aquí se prueban las solicitudes, no la aprobación.
  const jefe = await prisma().usuario.findFirstOrThrow({ where: { nombreUsuario: 'pvega' } });
  await prisma().planAuditoria.updateMany({
    where: { anio: ANIO, eliminadoEn: null },
    data: {
      estado: 'aprobado',
      numeroActaAprobacion: 'CV-001-2033',
      aprobadoEn: new Date(),
      aprobadoPor: jefe.id,
    },
  });
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso', () => {
  it('pedir un cambio es del Auditor y la Jefatura; resolverlo, solo de la Jefatura', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    const auditado = await entorno.ingresar('crios');
    expect(
      (await pedir({ tipo: 'cancelar', actividadId: 'x', motivo: 'x' }, gerencia)).estado,
    ).toBe(403);
    expect(
      (await pedir({ tipo: 'cancelar', actividadId: 'x', motivo: 'x' }, auditado)).estado,
    ).toBe(403);
    const id = '00000000-0000-4000-8000-000000000000';
    expect((await resolver(id, 'aprobar', auditor)).estado).toBe(403);
    expect((await resolver(id, 'rechazar', auditor, { motivo: 'x' })).estado).toBe(403);
  });

  it('Gerencia ve las solicitudes de un plan aprobado', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    const respuesta = await entorno.peticion(
      'GET',
      `${BASE}/${String(ANIO)}/solicitudes-cambio`,
      gerencia,
    );
    expect(respuesta.estado).toBe(200);
  });
});

describe('reglas de la solicitud', () => {
  it('en un plan en borrador no hay solicitudes: se edita directamente', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/2027/solicitudes-cambio`, auditor, {
      tipo: 'cancelar',
      actividadId: '00000000-0000-4000-8000-000000000000',
      motivo: 'x',
    });
    expect(respuesta.estado).toBe(409);
    expect(codigoError(respuesta.cuerpo)).toBe('TRANSICION_INVALIDA');
  });

  it('el motivo es obligatorio en los cuatro tipos', async () => {
    const actividad = await actividadPorCodigo('U1');
    for (const cuerpo of [
      { tipo: 'agregar', datos: { nombre: 'Algo', tipo: 'continua' } },
      { tipo: 'modificar', actividadId: actividad.id, datos: { nombre: 'Otro nombre' } },
      { tipo: 'reprogramar', actividadId: actividad.id, datos: { mesDestino: 8 } },
      { tipo: 'cancelar', actividadId: actividad.id },
    ]) {
      const sinMotivo = await pedir(cuerpo);
      expect(sinMotivo.estado, JSON.stringify(cuerpo)).toBe(400);
      const vacio = await pedir({ ...cuerpo, motivo: '   ' });
      expect(vacio.estado, JSON.stringify(cuerpo)).toBe(400);
    }
    expect(await solicitudes()).toHaveLength(0);
  });

  it('la edición directa del plan aprobado sigue bloqueada', async () => {
    const actividad = await actividadPorCodigo('U1');
    const respuesta = await entorno.peticion(
      'PATCH',
      `${BASE}/${String(ANIO)}/actividades/${actividad.id}`,
      jefatura,
      { version: actividad.version, nombre: 'Cambio directo' },
    );
    expect(respuesta.estado).toBe(422);
    expect(codigoError(respuesta.cuerpo)).toBe('PLAN_BLOQUEADO');
  });
});

describe('agregar una actividad', () => {
  let solicitudId: string;

  it('queda pendiente, rayada, y no suma horas ni cubre riesgos hasta que se apruebe (CA-01.4)', async () => {
    const a2 = (
      await prisma().integranteEquipoAuditoria.findUniqueOrThrow({ where: { codigo: 'A2' } })
    ).id;
    const horasAntes = await horasAsignadas();
    const respuesta = await pedirOk({
      tipo: 'agregar',
      motivo: 'La Gerencia pidió revisar el nuevo producto',
      datos: {
        nombre: 'Revisión del nuevo producto',
        tipo: 'solicitud_direccion',
        solicitadaPor: 'Gerencia General',
        meses: [10],
        horas: [{ integranteId: a2, horas: 80 }],
      },
    });
    solicitudId = respuesta.id;
    expect(respuesta.estado).toBe('pendiente');

    const nueva = (await actividadesDe()).find((a) => a.nombre === 'Revisión del nuevo producto');
    expect(nueva).toMatchObject({
      noPlanificada: true,
      tipo: 'solicitud_direccion',
      cambioPendiente: { solicitudId, tipo: 'agregar', solicitadoPor: 'Andrés Molina' },
    });
    expect(await horasAsignadas()).toBe(horasAntes);

    const [pendiente] = await solicitudes('pendiente');
    expect(pendiente).toMatchObject({
      id: solicitudId,
      tipo: 'agregar',
      estado: 'pendiente',
      motivo: 'La Gerencia pidió revisar el nuevo producto',
      codigoActividad: nueva?.codigo,
    });

    const fila = (await historial()).find((c) => c.solicitudCambioId === solicitudId);
    expect(fila).toMatchObject({
      accion: 'solicitud.creada',
      faseBorrador: false,
      motivo: 'La Gerencia pidió revisar el nuevo producto',
    });
  });

  it('avisa por correo a la Jefatura al pedirla', async () => {
    const jefaturaCorreo = (
      await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'pvega' } })
    ).correo;
    const pedida = await prisma().mensajeSalida.findMany({
      where: { asunto: 'Tiene una solicitud por aprobar', html: { contains: 'nuevo producto' } },
    });
    expect(pedida).toHaveLength(1);
    expect(pedida[0]?.destinatarios).toEqual([jefaturaCorreo]);
  });

  it('el Auditor no puede aprobar la solicitud; la Jefatura sí, y entonces suma horas', async () => {
    expect((await resolver(solicitudId, 'aprobar', auditor)).estado).toBe(403);
    const horasAntes = await horasAsignadas();
    expect((await resolver(solicitudId, 'aprobar')).estado).toBe(204);
    const aviso = await prisma().mensajeSalida.findMany({
      where: { asunto: `Su solicitud de cambio al PAAR ${String(ANIO)} fue aprobada` },
    });
    const correoSolicitante = (
      await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'amolina' } })
    ).correo;
    expect(aviso.at(-1)?.destinatarios).toEqual([correoSolicitante]);

    const aprobada = (await actividadesDe()).find(
      (a) => a.nombre === 'Revisión del nuevo producto',
    );
    expect(aprobada?.cambioPendiente).toBeNull();
    expect(await horasAsignadas()).toBe(horasAntes + 80);
    expect((await solicitudes()).find((s) => s.id === solicitudId)).toMatchObject({
      estado: 'aplicada',
      resueltoPor: expect.stringContaining('Vega') as string,
    });
    const creada = (await historial()).find(
      (c) => c.solicitudCambioId === solicitudId && c.accion === 'actividad.creada',
    );
    expect(creada?.motivo).toBe(
      'La Gerencia pidió revisar el nuevo producto (solicitado por Andrés Molina)',
    );
  });

  it('una solicitud resuelta no se vuelve a resolver', async () => {
    const otra = await resolver(solicitudId, 'aprobar');
    expect(otra.estado).toBe(409);
    expect(codigoError(otra.cuerpo)).toBe('TRANSICION_INVALIDA');
  });

  it('si se rechaza, la actividad nunca llega a existir y queda el motivo', async () => {
    const { id } = await pedirOk({
      tipo: 'agregar',
      motivo: 'Me parece útil',
      datos: { nombre: 'Trabajo que no se aprobará', tipo: 'continua', meses: [11] },
    });
    expect((await resolver(id, 'rechazar', jefatura, {})).estado).toBe(400);
    expect(
      (await resolver(id, 'rechazar', jefatura, { motivo: 'No hay horas disponibles' })).estado,
    ).toBe(204);
    expect((await actividadesDe()).map((a) => a.nombre)).not.toContain(
      'Trabajo que no se aprobará',
    );
    expect((await solicitudes()).find((s) => s.id === id)).toMatchObject({
      estado: 'rechazada',
      motivoRechazo: 'No hay horas disponibles',
    });
    const fila = (await historial()).find(
      (c) => c.solicitudCambioId === id && c.accion === 'solicitud.rechazada',
    );
    expect(fila?.motivo).toBe('No hay horas disponibles');
  });

  it('los datos mal formados se rechazan al pedirlos, no al aprobarlos', async () => {
    const sinUnidad = await pedir({
      tipo: 'agregar',
      motivo: 'x',
      datos: { nombre: 'Basada en riesgo sin unidad', tipo: 'basada_en_riesgo' },
    });
    expect(sinUnidad.estado).toBe(400);
    expect(sinUnidad.cuerpo.error.campos).toMatchObject({ codigoUnidad: 'REQUERIDO' });
  });
});

describe('modificar una actividad', () => {
  it('queda pendiente y bloquea otra solicitud sobre la misma actividad', async () => {
    const actividad = await actividadPorCodigo('U1');
    const { id } = await pedirOk({
      tipo: 'modificar',
      actividadId: actividad.id,
      motivo: 'Se amplía el alcance',
      datos: { nombre: 'Auditoría de crédito ampliada', meses: [3, 4, 5, 6] },
    });
    // Mientras está pendiente, la actividad conserva sus datos vigentes.
    const pendiente = await actividadPorCodigo('U1');
    expect(pendiente).toMatchObject({
      nombre: 'Auditoría de crédito',
      meses: [3, 4, 5],
      cambioPendiente: { solicitudId: id, tipo: 'modificar' },
      version: actividad.version,
    });

    const segunda = await pedir({
      tipo: 'cancelar',
      actividadId: actividad.id,
      motivo: 'Otra solicitud',
    });
    expect(segunda.estado).toBe(422);
    expect(codigoError(segunda.cuerpo)).toBe('CAMBIO_PENDIENTE');

    expect((await resolver(id, 'aprobar')).estado).toBe(204);
    const aplicada = await actividadPorCodigo('U1');
    expect(aplicada).toMatchObject({
      nombre: 'Auditoría de crédito ampliada',
      meses: [3, 4, 5, 6],
      cambioPendiente: null,
      version: actividad.version + 1,
    });
    const filas = (await historial()).filter(
      (c) => c.solicitudCambioId === id && c.accion === 'actividad.modificada',
    );
    expect(filas.map((f) => [f.objeto, f.antes, f.despues]).sort()).toEqual([
      ['Actividad U1 · meses', 'Mar–may', 'Mar–jun'],
      ['Actividad U1 · nombre', 'Auditoría de crédito', 'Auditoría de crédito ampliada'],
    ]);
    expect(filas.every((f) => !f.faseBorrador)).toBe(true);
    expect(filas[0]?.motivo).toBe('Se amplía el alcance (solicitado por Andrés Molina)');
  });

  it('un cambio que no cambia nada se rechaza', async () => {
    const actividad = await actividadPorCodigo('U1');
    const respuesta = await pedir({
      tipo: 'modificar',
      actividadId: actividad.id,
      motivo: 'Sin cambios',
      datos: { nombre: actividad.nombre },
    });
    expect(respuesta.estado).toBe(400);
    expect(respuesta.cuerpo.error.campos).toMatchObject({ datos: 'SIN_CAMBIOS' });
  });
});

describe('reprogramar una actividad', () => {
  it('mueve el inicio al mes destino conservando la separación, y la marca como reprogramada', async () => {
    const actividad = await actividadPorCodigo('U1');
    expect(actividad.meses).toEqual([3, 4, 5, 6]);
    const { id } = await pedirOk({
      tipo: 'reprogramar',
      actividadId: actividad.id,
      motivo: 'Cambió el calendario del área',
      datos: { mesDestino: 7 },
    });
    const solicitud = (await solicitudes('pendiente')).find((s) => s.id === id);
    expect(solicitud?.datos).toMatchObject({ mesDestino: 7, meses: [7, 8, 9, 10] });
    expect((await resolver(id, 'aprobar')).estado).toBe(204);
    expect(await actividadPorCodigo('U1')).toMatchObject({
      meses: [7, 8, 9, 10],
      estado: 'reprogramada',
    });
  });

  it('no se puede pasar de diciembre ni quedarse en el mismo mes', async () => {
    const actividad = await actividadPorCodigo('U1');
    const desborda = await pedir({
      tipo: 'reprogramar',
      actividadId: actividad.id,
      motivo: 'x',
      datos: { mesDestino: 12 },
    });
    expect(desborda.estado).toBe(400);
    expect(desborda.cuerpo.error.campos).toMatchObject({ mesDestino: 'VALOR_MUY_ALTO' });
    const igual = await pedir({
      tipo: 'reprogramar',
      actividadId: actividad.id,
      motivo: 'x',
      datos: { mesDestino: 7 },
    });
    expect(igual.estado).toBe(400);
  });
});

describe('cancelar una actividad', () => {
  it('no se elimina: se cancela, deja de contar y ya no admite cambios', async () => {
    const actividad = await actividadPorCodigo('U1');
    const horasAntes = await horasAsignadas();
    const { id } = await pedirOk({
      tipo: 'cancelar',
      actividadId: actividad.id,
      motivo: 'El área se fusionó',
    });
    expect((await resolver(id, 'aprobar')).estado).toBe(204);
    expect(await actividadPorCodigo('U1')).toMatchObject({ estado: 'cancelada' });
    expect(await horasAsignadas()).toBe(horasAntes - actividad.totalHoras);
    const estado = (await historial()).find(
      (c) => c.solicitudCambioId === id && c.objeto === 'Actividad U1 · estado',
    );
    expect(estado).toMatchObject({ antes: 'reprogramada', despues: 'cancelada' });

    const otra = await pedir({
      tipo: 'modificar',
      actividadId: actividad.id,
      motivo: 'x',
      datos: { nombre: 'Intento sobre una cancelada' },
    });
    expect(otra.estado).toBe(422);
    expect(codigoError(otra.cuerpo)).toBe('ACTIVIDAD_CERRADA');
  });
});

describe('cuando lo pide la Jefatura', () => {
  it('se aplica en el mismo acto con su motivo, sin pasar por la bandeja', async () => {
    const actividad = await actividadPorCodigo('C1');
    const respuesta = await pedirOk(
      {
        tipo: 'modificar',
        actividadId: actividad.id,
        motivo: 'Corrección de la Jefatura',
        datos: { objetivo: 'Verificar la liquidez diaria' },
      },
      jefatura,
    );
    expect(respuesta.estado).toBe('aplicada');
    expect(await actividadPorCodigo('C1')).toMatchObject({
      objetivo: 'Verificar la liquidez diaria',
      cambioPendiente: null,
    });
    expect((await solicitudes('pendiente')).map((s) => s.id)).not.toContain(respuesta.id);
    const fila = (await historial()).find((c) => c.solicitudCambioId === respuesta.id);
    expect(fila?.motivo).toBe('Corrección de la Jefatura');
  });

  it('también puede agregar y cancelar de inmediato', async () => {
    const agregada = await pedirOk(
      {
        tipo: 'agregar',
        motivo: 'Trabajo urgente',
        datos: { nombre: 'Revisión urgente de cartera', tipo: 'continua', meses: [12] },
      },
      jefatura,
    );
    expect(agregada.estado).toBe('aplicada');
    const nueva = (await actividadesDe()).find((a) => a.nombre === 'Revisión urgente de cartera');
    expect(nueva).toMatchObject({ noPlanificada: true, cambioPendiente: null });
    const cancelada = await pedirOk(
      { tipo: 'cancelar', actividadId: nueva?.id, motivo: 'Ya no hace falta' },
      jefatura,
    );
    expect(cancelada.estado).toBe('aplicada');
  });

  it('nadie aprueba su propia solicitud (segregación de funciones)', async () => {
    const actividad = await actividadPorCodigo('C2');
    const jefe = await prisma().usuario.findFirstOrThrow({ where: { nombreUsuario: 'pvega' } });
    const plan = await prisma().planAuditoria.findFirstOrThrow({
      where: { anio: ANIO, eliminadoEn: null },
    });
    const propia = await prisma().solicitudCambioPlan.create({
      data: {
        planId: plan.id,
        tipo: 'cancelar',
        actividadId: actividad.id,
        motivo: 'Solicitud propia',
        solicitadoPor: jefe.id,
      },
    });
    const respuesta = await resolver(propia.id, 'aprobar');
    expect(respuesta.estado).toBe(403);
    expect(codigoError(respuesta.cuerpo)).toBe('VIOLACION_SEGREGACION');
    await prisma().solicitudCambioPlan.update({
      where: { id: propia.id },
      data: { estado: 'rechazada' },
    });
  });
});

describe('historial del plan (RF-19)', () => {
  it('se lee de lo más reciente a lo más antiguo, paginado y con el motivo', async () => {
    const respuesta = await entorno.peticion(
      'GET',
      `${BASE}/${String(ANIO)}/cambios?tamanoPagina=5&pagina=1`,
      jefatura,
    );
    expect(respuesta.estado).toBe(200);
    const cuerpo = respuesta.cuerpo as unknown as {
      datos: { ocurridoEn: string; objeto: string; motivo: string | null }[];
      pagina: number;
      tamanoPagina: number;
      total: number;
    };
    expect(cuerpo.datos).toHaveLength(5);
    expect(cuerpo.total).toBeGreaterThan(15);
    const fechas = cuerpo.datos.map((fila) => fila.ocurridoEn);
    expect([...fechas].sort().reverse()).toEqual(fechas);
  });

  it('se puede separar el borrador del historial formal', async () => {
    const lista = async (fase: string) =>
      (
        (
          await entorno.peticion(
            'GET',
            `${BASE}/${String(ANIO)}/cambios?fase=${fase}&tamanoPagina=100`,
            jefatura,
          )
        ).cuerpo as unknown as { datos: { faseBorrador: boolean }[] }
      ).datos;
    const borrador = await lista('borrador');
    const formal = await lista('formal');
    expect(borrador.length).toBeGreaterThan(0);
    expect(borrador.every((f) => f.faseBorrador)).toBe(true);
    expect(formal.length).toBeGreaterThan(0);
    expect(formal.every((f) => !f.faseBorrador)).toBe(true);
  });

  it('se exporta a CSV con BOM y neutralizando las fórmulas', async () => {
    await pedirOk(
      {
        tipo: 'agregar',
        motivo: '=HYPERLINK("http://ejemplo.invalido")',
        datos: { nombre: '=1+1 trabajo', tipo: 'continua', meses: [2] },
      },
      jefatura,
    );
    const respuesta = await entorno.aplicacion.inject({
      method: 'GET',
      url: `${BASE}/${String(ANIO)}/cambios?formato=csv`,
      headers: {
        origin: ORIGEN_PERMITIDO,
        cookie: `${NOMBRE_COOKIE_SESION}=${jefatura.cookie ?? ''}`,
      },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.headers['content-type']).toContain('text/csv');
    expect(respuesta.headers['content-disposition']).toContain('historial-paar-2033.csv');
    const texto = respuesta.body;
    expect(texto.codePointAt(0)).toBe(0xfeff);
    expect(texto).toContain('"Fecha";"Persona";"Rol";"Acción"');
    // Las fórmulas se neutralizan con un apóstrofo y no quedan al inicio de ninguna celda.
    expect(texto).toContain(`"'=HYPERLINK(""http://ejemplo.invalido"")`);
    expect(texto).not.toContain('"=HYPERLINK');
    expect(texto.split(String.fromCodePoint(13, 10)).length).toBeGreaterThan(15);
  });

  it('Gerencia lee el historial de un plan aprobado, pero no el de un borrador', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    expect(
      (await entorno.peticion('GET', `${BASE}/${String(ANIO)}/cambios`, gerencia)).estado,
    ).toBe(200);
    expect((await entorno.peticion('GET', `${BASE}/2027/cambios`, gerencia)).estado).toBe(404);
  });

  it('el auditado y el administrador no lo ven', async () => {
    for (const usuario of ['crios', 'admin']) {
      const conexion = await entorno.ingresar(usuario);
      expect(
        (await entorno.peticion('GET', `${BASE}/${String(ANIO)}/cambios`, conexion)).estado,
      ).toBe(403);
    }
  });
});

describe('anular la aprobación', () => {
  it('rechaza las solicitudes pendientes y devuelve las actividades a su estado', async () => {
    const actividad = await actividadPorCodigo('C2');
    const modificar = await pedirOk({
      tipo: 'modificar',
      actividadId: actividad.id,
      motivo: 'Pendiente al anular',
      datos: { objetivo: 'Nuevo objetivo' },
    });
    const agregar = await pedirOk({
      tipo: 'agregar',
      motivo: 'Alta pendiente al anular',
      datos: { nombre: 'Alta que se pierde', tipo: 'continua', meses: [4] },
    });
    const anular = await entorno.peticion(
      'POST',
      `${BASE}/${String(ANIO)}/anular-aprobacion`,
      jefatura,
      { motivo: 'Se reabre el plan' },
    );
    expect(anular.estado).toBe(204);

    const todas = await solicitudes();
    for (const id of [modificar.id, agregar.id]) {
      expect(todas.find((s) => s.id === id)).toMatchObject({
        estado: 'rechazada',
        motivoRechazo: 'Se anuló la aprobación del plan',
      });
    }
    const vigentes = await actividadesDe();
    expect(vigentes.map((a) => a.nombre)).not.toContain('Alta que se pierde');
    expect(vigentes.every((a) => a.cambioPendiente === null)).toBe(true);
    // Quien las pidió se entera de que quedaron sin efecto.
    const avisos = await entorno.baseDatos.prisma.mensajeSalida.findMany({
      where: {
        asunto: { contains: `Su solicitud de cambio al PAAR ${String(ANIO)} quedó sin efecto` },
      },
    });
    expect(avisos.length).toBeGreaterThanOrEqual(2);
  });
});

describe('con las solicitudes pendientes de la demostración (plan 2026)', () => {
  const listar = async () => {
    const { cuerpo } = await entorno.peticion(
      'GET',
      `${BASE}/2026/solicitudes-cambio?estado=pendiente`,
      jefatura,
    );
    return (cuerpo.datos as unknown[]).map((s) => esquemaRespuestaSolicitudCambio.parse(s));
  };
  const actividadesDe2026 = async () => {
    const { cuerpo } = await entorno.peticion('GET', `${BASE}/2026/actividades`, jefatura);
    return (cuerpo.datos as unknown[]).map((a) => esquemaRespuestaActividad.parse(a));
  };
  const aprobar = (id: string) =>
    entorno.peticion('POST', `${BASE}/2026/solicitudes-cambio/${id}/aprobar`, jefatura);

  it('el alta pendiente existe como actividad aparte y la reprogramación deja la actividad intacta', async () => {
    const pendientes = await listar();
    expect(pendientes.map((s) => s.tipo).sort()).toEqual(['agregar', 'reprogramar']);
    const actividades = await actividadesDe2026();
    expect(actividades.find((a) => a.codigo === 'N4')).toMatchObject({
      noPlanificada: true,
      cambioPendiente: { tipo: 'agregar' },
    });
    expect(actividades.find((a) => a.codigo === 'U10')).toMatchObject({
      meses: [12],
      cambioPendiente: { tipo: 'reprogramar' },
    });
  });

  it('al aprobar la reprogramación la actividad se mueve al mes pedido y conserva sus horas', async () => {
    const solicitud = (await listar()).find((s) => s.tipo === 'reprogramar');
    expect((await aprobar(solicitud?.id ?? '')).estado).toBe(204);
    const u10 = (await actividadesDe2026()).find((a) => a.codigo === 'U10');
    expect(u10).toMatchObject({ meses: [3], estado: 'reprogramada', cambioPendiente: null });
    expect(u10?.totalHoras).toBeGreaterThan(0);
  });

  it('al aprobar el alta, la actividad cuenta y deja de estar pendiente', async () => {
    const solicitud = (await listar()).find((s) => s.tipo === 'agregar');
    expect((await aprobar(solicitud?.id ?? '')).estado).toBe(204);
    expect((await actividadesDe2026()).find((a) => a.codigo === 'N4')).toMatchObject({
      cambioPendiente: null,
      totalHoras: 120,
      noPlanificada: true,
    });
  });
});
