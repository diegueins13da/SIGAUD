import 'reflect-metadata';
import {
  esquemaRespuestaCapacidad,
  esquemaRespuestaMapaCalor,
  esquemaRespuestaPlan,
  esquemaRespuestaPrioridad,
  esquemaRespuestaUnidad,
  type RespuestaCapacidad,
  type RespuestaPlan,
  type RespuestaPrioridad,
  type RespuestaUnidad,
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
let entorno: EntornoHttp;
let jefatura: Conexion;
let auditor: Conexion;

const codigo = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;
const prisma = () => entorno.baseDatos.prisma;

async function obtenerPlan(anio: number): Promise<RespuestaPlan> {
  const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/${String(anio)}`, jefatura);
  expect(estado).toBe(200);
  return esquemaRespuestaPlan.parse(cuerpo.datos);
}
async function unidadesDe(anio: number): Promise<RespuestaUnidad[]> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(anio)}/unidades`, jefatura);
  return (cuerpo.datos as unknown[]).map((unidad) => esquemaRespuestaUnidad.parse(unidad));
}
async function prioridadDe(anio: number): Promise<RespuestaPrioridad> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(anio)}/prioridad`, jefatura);
  return esquemaRespuestaPrioridad.parse(cuerpo.datos);
}
async function historialDe(anio: number) {
  const plan = await prisma().planAuditoria.findFirstOrThrow({
    where: { anio, eliminadoEn: null },
  });
  return prisma().cambioPlan.findMany({
    where: { planId: plan.id },
    orderBy: { ocurridoEn: 'asc' },
  });
}
/** Crea un plan en blanco (con la matriz del último plan) y devuelve su año. */
async function crearPlanEnBlanco(anio: number, conexion = jefatura): Promise<void> {
  const { estado } = await entorno.peticion('POST', BASE, conexion, { anio, origen: 'en_blanco' });
  expect(estado).toBe(201);
}
/** Las actividades llegan con T-404; mientras tanto la prueba las inserta directo. */
async function agregarActividad(
  anio: number,
  datos: { codigo: string; codigoUnidad?: string; tipo?: string; meses?: number[] },
): Promise<void> {
  const plan = await prisma().planAuditoria.findFirstOrThrow({
    where: { anio, eliminadoEn: null },
  });
  await prisma().actividadPlan.create({
    data: {
      planId: plan.id,
      codigo: datos.codigo,
      ...(datos.codigoUnidad ? { codigoUnidad: datos.codigoUnidad } : {}),
      nombre: `Trabajo ${datos.codigo}`,
      tipo: datos.tipo ?? 'basada_en_riesgo',
      meses: datos.meses ?? [3],
    },
  });
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso', () => {
  it('Auditor y Jefatura ven los planes; Gerencia solo los aprobados o enviados; Auditado y Administrador, ninguno', async () => {
    const ver = async (usuario: string) => {
      const conexion = await entorno.ingresar(usuario);
      const { estado, cuerpo } = await entorno.peticion('GET', BASE, conexion);
      return {
        estado,
        anios: estado === 200 ? (cuerpo.datos as { anio: number }[]).map((p) => p.anio) : [],
      };
    };
    expect((await ver('pvega')).anios).toEqual([2027, 2026]);
    expect((await ver('amolina')).anios).toEqual([2027, 2026]);
    expect((await ver('gerencia')).anios).toEqual([2026]);
    expect((await ver('crios')).estado).toBe(403);
    expect((await ver('admin')).estado).toBe(403);
  });

  it('el borrador de 2027 es 404 para Gerencia, igual que un plan inexistente', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    for (const ruta of [
      '2027',
      '2027/unidades',
      '2027/prioridad',
      '2027/capacidad',
      '2027/mapa-calor',
    ]) {
      expect((await entorno.peticion('GET', `${BASE}/${ruta}`, gerencia)).estado, ruta).toBe(404);
    }
  });

  it('solo la Jefatura aprueba, edita la matriz y registra el envío; el Auditor crea y elimina borradores', async () => {
    for (const [metodo, ruta, cuerpo] of [
      ['POST', '2027/aprobar', { acta: 'X-1' }],
      ['POST', '2027/anular-aprobacion', { motivo: 'x' }],
      ['POST', '2027/envio', { enviadoEl: '2026-11-01' }],
      ['PATCH', '2027', { version: 1, objetivos: ['x'] }],
      ['POST', '2027/unidades', { codigo: 'Z1', nombre: 'Prueba', impacto: 1, probabilidad: 1 }],
      ['PUT', '2027/horas-adicionales', []],
    ] as const) {
      const respuesta = await entorno.peticion(metodo, `${BASE}/${ruta}`, auditor, cuerpo);
      expect(respuesta.estado, `${metodo} ${ruta}`).toBe(403);
    }
  });
});

describe('plan 2027 de la demostración', () => {
  it('entrega el detalle con el contexto, la capacidad y la fecha límite', async () => {
    const plan = await obtenerPlan(2027);
    expect(plan).toMatchObject({
      estado: 'borrador',
      cantidadUnidades: 12,
      fechaLimiteEnvio: '15/12',
      capacidad: { personas: 4, diasLaborables: 234, horasPorDia: 8, horasCapacitacion: 80 },
    });
    expect(plan.contexto.length).toBeGreaterThan(3);
  });

  it('la capacidad reproduce el Excel: 5 668 horas disponibles y 1 417 por persona (RF-16)', async () => {
    const { cuerpo } = await entorno.peticion('GET', `${BASE}/2027/capacidad`, jefatura);
    const capacidad: RespuestaCapacidad = esquemaRespuestaCapacidad.parse(cuerpo.datos);
    expect(capacidad.calculada).toEqual({
      bruta: 7488,
      capacitacion: 320,
      administracion: 750,
      reserva: 750,
      disponibles: 5668,
      porPersona: 1417,
    });
    expect(Object.fromEntries(capacidad.uso.map((u) => [u.destino, u.horas]))).toMatchObject({
      basada_en_riesgo: 3400,
      normativa: 1250,
      seguimiento: 570,
      informes: 448,
    });
    expect(capacidad.totalAsignado).toBe(5668);
    expect(capacidad.diferenciaConDisponibles).toBe(0);
    expect(capacidad.integrantes.map((p) => [p.codigo, p.total, p.diferencia]).sort()).toEqual([
      ['A1', 1417, 0],
      ['A2', 1417, 0],
      ['A3', 1416, -1],
      ['AI', 1418, 1],
    ]);
  });

  it('las unidades vienen ordenadas por puntaje con su nivel calculado (RF-11)', async () => {
    const unidades = await unidadesDe(2027);
    expect(unidades).toHaveLength(12);
    const puntajes = unidades.map((u) => u.puntaje);
    expect(puntajes).toEqual([...puntajes].sort((a, b) => b - a));
    const u4 = unidades.find((u) => u.codigo === 'U4');
    expect(u4).toMatchObject({
      impacto: 5,
      probabilidad: 4,
      puntaje: 20,
      nivel: { nombre: 'Crítico', color: 'rojo' },
    });
  });

  it('el mapa de calor trae 5 × 5 celdas con los códigos de las unidades', async () => {
    const { cuerpo } = await entorno.peticion('GET', `${BASE}/2027/mapa-calor`, jefatura);
    const mapa = esquemaRespuestaMapaCalor.parse(cuerpo.datos);
    expect(mapa.tamano).toBe(5);
    expect(mapa.celdas).toHaveLength(25);
    expect(mapa.celdas[0]).toMatchObject({ impacto: 5, probabilidad: 1 });
    const celda = mapa.celdas.find((c) => c.impacto === 5 && c.probabilidad === 4);
    expect(celda?.unidades).toContain('U4');
    expect(celda?.nivel).toEqual({ nombre: 'Crítico', color: 'rojo' });
    expect(mapa.celdas.flatMap((c) => c.unidades)).toHaveLength(12);
  });

  it('el panel de prioridad ordena por puntaje y marca las obligatorias (Alto y Crítico)', async () => {
    const prioridad = await prioridadDe(2027);
    expect(prioridad.nivelesObligatorios).toEqual(['Crítico', 'Alto']);
    const puntajes = prioridad.ranking.map((u) => u.puntaje);
    expect(puntajes).toEqual([...puntajes].sort((a, b) => b - a));
    expect(prioridad.ranking.find((u) => u.codigo === 'U4')).toMatchObject({
      obligatoria: true,
      mesInicio: 3,
    });
    // La demostración programa todas sus unidades de mayor riesgo.
    expect(prioridad.sinActividad).toEqual([]);
    expect(prioridad.sinJustificar).toEqual([]);
  });
});

describe('crear un plan (RF-10)', () => {
  it('en blanco conserva la matriz y los supuestos del último plan, y toma el contexto de la cooperativa', async () => {
    await crearPlanEnBlanco(2030, auditor);
    const plan = await obtenerPlan(2030);
    expect(plan).toMatchObject({
      estado: 'borrador',
      origen: 'en_blanco',
      cantidadUnidades: 12,
      cantidadActividades: 0,
      capacidad: { personas: 4, diasLaborables: 234 },
    });
    expect(plan.contexto.map((par) => par.etiqueta)).toEqual(
      expect.arrayContaining(['Segmento', 'Activos', 'Cartera', 'Morosidad']),
    );
    expect(plan.contexto.find((par) => par.etiqueta === 'Activos')?.valor).toBe(
      'USD 58,4 millones',
    );
    // La justificación de «sin trabajo» es de cada año: no se arrastra.
    const unidades = await prisma().unidadAuditable.findMany({ where: { plan: { anio: 2030 } } });
    expect(unidades.every((u) => u.justificacionSinTrabajo === '')).toBe(true);
  });

  it('deja el rastro en el historial y en la bitácora', async () => {
    const historial = await historialDe(2030);
    expect(historial).toHaveLength(1);
    expect(historial[0]).toMatchObject({
      accion: 'plan.creado',
      objeto: 'Plan',
      nombreActor: 'Andrés Molina',
      faseBorrador: true,
    });
    expect(historial[0]?.despues).toContain('en blanco, con la matriz del plan 2027');
    const bitacora = await prisma().bitacora.findFirst({
      where: { accion: 'plan.creado' },
      orderBy: { id: 'desc' },
    });
    expect(bitacora?.despues).toMatchObject({ anio: 2030, origen: 'en_blanco' });
  });

  it('no permite crear dos planes para el mismo año', async () => {
    const { estado, cuerpo } = await entorno.peticion('POST', BASE, jefatura, {
      anio: 2030,
      origen: 'en_blanco',
    });
    expect(estado).toBe(422);
    expect(codigo(cuerpo)).toBe('PLAN_ANIO_EXISTE');
  });

  it('copia de un plan anterior: matriz, supuestos, objetivos, trabajos y horas, sin la justificación de «sin trabajo»', async () => {
    await prisma().unidadAuditable.updateMany({
      where: { plan: { anio: 2027 }, codigo: 'U5' },
      data: { justificacionSinTrabajo: 'Se audita en 2029' },
    });
    const { estado } = await entorno.peticion('POST', BASE, jefatura, {
      anio: 2031,
      origen: 'copia',
      copiarDesdeAnio: 2027,
    });
    expect(estado).toBe(201);

    const origen = await prisma().planAuditoria.findFirstOrThrow({
      where: { anio: 2027 },
      include: { actividades: { include: { horas: true } }, horasAdicionales: true },
    });
    const copia = await prisma().planAuditoria.findFirstOrThrow({
      where: { anio: 2031 },
      include: {
        actividades: { include: { horas: true } },
        horasAdicionales: true,
        unidades: true,
      },
    });
    expect(copia.origen).toBe('copia:2027');
    expect(copia.objetivos).toEqual(origen.objetivos);
    expect(copia.unidades).toHaveLength(12);
    expect(copia.unidades.every((u) => u.justificacionSinTrabajo === '')).toBe(true);
    expect(copia.actividades).toHaveLength(origen.actividades.length);
    expect(copia.actividades.every((a) => a.estado === 'planificada')).toBe(true);
    const horas = (actividades: typeof origen.actividades) =>
      actividades.flatMap((a) => a.horas).reduce((suma, h) => suma + h.horas, 0);
    expect(horas(copia.actividades)).toBe(horas(origen.actividades));
    expect(copia.horasAdicionales).toHaveLength(origen.horasAdicionales.length);

    const capacidad = await prisma().capacidadPlan.findUniqueOrThrow({
      where: { planId: copia.id },
    });
    expect(capacidad).toMatchObject({ personas: 4, diasLaborables: 234, horasCapacitacion: 80 });
  });

  it('la copia no repite las solicitudes de la dirección', async () => {
    const plan = await prisma().planAuditoria.findFirstOrThrow({ where: { anio: 2027 } });
    await prisma().actividadPlan.create({
      data: {
        planId: plan.id,
        codigo: 'S1',
        nombre: 'Pedido de Gerencia',
        tipo: 'solicitud_direccion',
        solicitadaPor: 'Gerencia General',
        meses: [5],
      },
    });
    await entorno.peticion('POST', BASE, jefatura, {
      anio: 2032,
      origen: 'copia',
      copiarDesdeAnio: 2027,
    });
    const copiadas = await prisma().actividadPlan.count({
      where: { plan: { anio: 2032 }, tipo: 'solicitud_direccion' },
    });
    expect(copiadas).toBe(0);
    await prisma().actividadPlan.deleteMany({ where: { planId: plan.id, codigo: 'S1' } });
  });

  it('valida el origen, el año y que el plan que se copia exista', async () => {
    const sinAnio = await entorno.peticion('POST', BASE, jefatura, { anio: 2040, origen: 'copia' });
    expect(sinAnio.estado).toBe(400);
    expect(sinAnio.cuerpo.error.campos).toMatchObject({ copiarDesdeAnio: 'INVALIDO' });
    const inexistente = await entorno.peticion('POST', BASE, jefatura, {
      anio: 2040,
      origen: 'copia',
      copiarDesdeAnio: 2010,
    });
    expect(inexistente.estado).toBe(404);
    const importacion = await entorno.peticion('POST', BASE, jefatura, {
      anio: 2040,
      origen: 'importacion',
    });
    expect(importacion.estado).toBe(400);
    const anioMalo = await entorno.peticion('POST', BASE, jefatura, {
      anio: 1900,
      origen: 'en_blanco',
    });
    expect(anioMalo.estado).toBe(400);
  });
});

describe('eliminar un borrador (RF-23)', () => {
  it('un borrador se elimina lógicamente, con motivo, y libera el año', async () => {
    const { estado } = await entorno.peticion('DELETE', `${BASE}/2032`, auditor, {
      motivo: 'Se creó por error',
    });
    expect(estado).toBe(204);
    expect((await entorno.peticion('GET', `${BASE}/2032`, jefatura)).estado).toBe(404);
    const fila = await prisma().planAuditoria.findFirstOrThrow({ where: { anio: 2032 } });
    expect(fila.eliminadoEn).not.toBeNull();
    const historial = await prisma().cambioPlan.findMany({
      where: { planId: fila.id, accion: 'plan.eliminado' },
    });
    expect(historial[0]).toMatchObject({ motivo: 'Se creó por error', faseBorrador: true });

    // El año queda libre: se puede crear de nuevo.
    expect(
      (await entorno.peticion('POST', BASE, jefatura, { anio: 2032, origen: 'en_blanco' })).estado,
    ).toBe(201);
    expect(await prisma().planAuditoria.count({ where: { anio: 2032 } })).toBe(2);
  });

  it('el motivo es opcional', async () => {
    expect((await entorno.peticion('DELETE', `${BASE}/2032`, jefatura)).estado).toBe(204);
  });

  it('un plan aprobado o enviado no se elimina', async () => {
    const respuesta = await entorno.peticion('DELETE', `${BASE}/2026`, jefatura);
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('PLAN_BLOQUEADO');
  });
});

describe('editar contexto, objetivos y capacidad', () => {
  it('guarda los cambios con control de versión y deja un renglón por cada uno en el historial', async () => {
    const antes = await obtenerPlan(2031);
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2031`, jefatura, {
      version: antes.version,
      objetivos: ['Cubrir los riesgos críticos'],
      capacidad: { ...antes.capacidad, personas: 5, porcentajeReserva: 15 },
    });
    expect(respuesta.estado).toBe(204);
    const despues = await obtenerPlan(2031);
    expect(despues).toMatchObject({
      objetivos: ['Cubrir los riesgos críticos'],
      capacidad: { personas: 5, porcentajeReserva: 15, diasLaborables: 234 },
      version: antes.version + 1,
    });

    const historial = await historialDe(2031);
    const objetos = historial.filter((h) => h.accion === 'plan.modificado').map((h) => h.objeto);
    expect(objetos).toEqual(
      expect.arrayContaining(['Objetivos', 'Capacidad · Personas', 'Capacidad · % de reserva']),
    );
    expect(objetos).not.toContain('Capacidad · Días laborables');
    const personas = historial.find((h) => h.objeto === 'Capacidad · Personas');
    expect(personas).toMatchObject({ antes: '4', despues: '5' });
  });

  it('una versión desactualizada responde CONFLICTO_VERSION y no cambia nada', async () => {
    const actual = await obtenerPlan(2031);
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2031`, jefatura, {
      version: actual.version - 1,
      brechas: ['x'],
    });
    expect(respuesta.estado).toBe(409);
    expect(codigo(respuesta.cuerpo)).toBe('CONFLICTO_VERSION');
    expect((await obtenerPlan(2031)).brechas).toEqual(actual.brechas);
  });

  it('valida los rangos de la capacidad y exige al menos un campo', async () => {
    const { version, capacidad } = await obtenerPlan(2031);
    const mala = await entorno.peticion('PATCH', `${BASE}/2031`, jefatura, {
      version,
      capacidad: { ...capacidad, porcentajeReserva: 150 },
    });
    expect(mala.estado).toBe(400);
    expect((await entorno.peticion('PATCH', `${BASE}/2031`, jefatura, { version })).estado).toBe(
      400,
    );
  });

  it('guarda las horas de seguimiento e informes por integrante y registra lo que cambió', async () => {
    const equipo = await prisma().integranteEquipoAuditoria.findMany({
      where: { codigo: { in: ['A1', 'A2'] } },
    });
    const a1 = equipo.find((i) => i.codigo === 'A1');
    const a2 = equipo.find((i) => i.codigo === 'A2');
    const respuesta = await entorno.peticion('PUT', `${BASE}/2031/horas-adicionales`, jefatura, [
      { integranteId: a1?.id, horasSeguimiento: 90, horasInformes: 0 },
      { integranteId: a2?.id, horasSeguimiento: 77, horasInformes: 0 },
    ]);
    expect(respuesta.estado).toBe(204);
    const historial = await historialDe(2031);
    const cambios = historial.filter((h) => h.objeto.startsWith('Horas de seguimiento'));
    expect(cambios.map((h) => [h.objeto, h.antes, h.despues])).toEqual([
      ['Horas de seguimiento · A1', '77', '90'],
    ]);

    const repetido = await entorno.peticion('PUT', `${BASE}/2031/horas-adicionales`, jefatura, [
      { integranteId: a1?.id, horasSeguimiento: 1, horasInformes: 1 },
      { integranteId: a1?.id, horasSeguimiento: 2, horasInformes: 2 },
    ]);
    expect(repetido.cuerpo.error.campos).toMatchObject({ integranteId: 'REPETIDO' });
    const inexistente = await entorno.peticion('PUT', `${BASE}/2031/horas-adicionales`, jefatura, [
      {
        integranteId: '00000000-0000-4000-8000-000000000000',
        horasSeguimiento: 1,
        horasInformes: 1,
      },
    ]);
    expect(inexistente.cuerpo.error.campos).toMatchObject({ integranteId: 'NO_EXISTE' });
  });
});

describe('matriz de riesgos (RF-11)', () => {
  it('agrega, edita y quita una unidad, y cada cambio queda en el historial', async () => {
    const creada = await entorno.peticion('POST', `${BASE}/2030/unidades`, jefatura, {
      codigo: 'u20',
      nombre: 'Seguridad física',
      duenoProceso: 'Gerencia Administrativa',
      impacto: 4,
      probabilidad: 3,
    });
    expect(creada.estado).toBe(201);
    expect(creada.cuerpo.datos).toEqual({ codigo: 'U20' });

    let unidad = (await unidadesDe(2030)).find((u) => u.codigo === 'U20');
    expect(unidad).toMatchObject({
      puntaje: 12,
      nivel: { nombre: 'Alto', color: 'naranja' },
      justificacionSinTrabajo: '',
    });

    const edicion = await entorno.peticion('PATCH', `${BASE}/2030/unidades/U20`, jefatura, {
      impacto: 5,
      ultimaAuditoria: 'Nunca',
    });
    expect(edicion.estado).toBe(204);
    unidad = (await unidadesDe(2030)).find((u) => u.codigo === 'U20');
    expect(unidad).toMatchObject({
      impacto: 5,
      puntaje: 15,
      ultimaAuditoria: 'Nunca',
      nivel: { nombre: 'Alto' },
    });

    const historial = (await historialDe(2030)).filter((h) => h.objeto.startsWith('Unidad U20'));
    // Las entradas de una misma operación comparten la hora de la transacción: se comparan sin depender del orden.
    expect(historial.map((h) => [h.accion, h.objeto, h.antes, h.despues]).sort()).toEqual(
      [
        ['unidad.creada', 'Unidad U20', null, 'Seguridad física (impacto 4, probabilidad 3)'],
        ['unidad.modificada', 'Unidad U20 · impacto', '4', '5'],
        ['unidad.modificada', 'Unidad U20 · última auditoría', '—', 'Nunca'],
      ].sort(),
    );

    expect((await entorno.peticion('DELETE', `${BASE}/2030/unidades/U20`, jefatura)).estado).toBe(
      204,
    );
    expect((await unidadesDe(2030)).some((u) => u.codigo === 'U20')).toBe(false);
  });

  it('cambiar un campo por el mismo valor no deja rastro', async () => {
    const antes = (await historialDe(2030)).length;
    const respuesta = await entorno.peticion('PATCH', `${BASE}/2030/unidades/U4`, jefatura, {
      impacto: 5,
    });
    expect(respuesta.estado).toBe(204);
    expect((await historialDe(2030)).length).toBe(antes);
  });

  it('el impacto y la probabilidad no pueden pasar del tamaño de la escala', async () => {
    await prisma().configuracionAuditoria.update({ where: { id: 1 }, data: { tamanoEscala: 4 } });
    try {
      const mala = await entorno.peticion('POST', `${BASE}/2030/unidades`, jefatura, {
        codigo: 'U21',
        nombre: 'Fuera de escala',
        impacto: 5,
        probabilidad: 4,
      });
      expect(mala.estado).toBe(400);
      expect(mala.cuerpo.error.campos).toEqual({ impacto: 'FUERA_DE_ESCALA' });
      const edicion = await entorno.peticion('PATCH', `${BASE}/2030/unidades/U4`, jefatura, {
        probabilidad: 5,
      });
      expect(edicion.cuerpo.error.campos).toMatchObject({ probabilidad: 'FUERA_DE_ESCALA' });
    } finally {
      await prisma().configuracionAuditoria.update({ where: { id: 1 }, data: { tamanoEscala: 5 } });
    }
  });

  it('rechaza un código repetido, uno mal formado y una unidad inexistente', async () => {
    const repetido = await entorno.peticion('POST', `${BASE}/2030/unidades`, jefatura, {
      codigo: 'U4',
      nombre: 'Repetida',
      impacto: 1,
      probabilidad: 1,
    });
    expect(repetido.estado).toBe(409);
    expect(codigo(repetido.cuerpo)).toBe('DUPLICADO');
    const malo = await entorno.peticion('POST', `${BASE}/2030/unidades`, jefatura, {
      codigo: '9X',
      nombre: 'Mala',
      impacto: 1,
      probabilidad: 1,
    });
    expect(malo.estado).toBe(400);
    expect(
      (await entorno.peticion('PATCH', `${BASE}/2030/unidades/U99`, jefatura, { impacto: 1 }))
        .estado,
    ).toBe(404);
    expect((await entorno.peticion('PATCH', `${BASE}/2030/unidades/U4`, jefatura, {})).estado).toBe(
      400,
    );
  });

  it('no se quita una unidad que todavía tiene actividades', async () => {
    await agregarActividad(2030, { codigo: 'T1', codigoUnidad: 'U8', meses: [2] });
    const respuesta = await entorno.peticion('DELETE', `${BASE}/2030/unidades/U8`, jefatura);
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('UNIDAD_CON_ACTIVIDADES');
    expect(respuesta.cuerpo.error.detalles).toEqual({ actividades: 1 });
    await prisma().actividadPlan.deleteMany({ where: { plan: { anio: 2030 } } });
  });

  it('un plan aprobado no admite cambios directos en la matriz (PLAN_BLOQUEADO)', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/2026/unidades`, jefatura, {
      codigo: 'U30',
      nombre: 'No debe entrar',
      impacto: 1,
      probabilidad: 1,
    });
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('PLAN_BLOQUEADO');
    expect(
      (await entorno.peticion('PATCH', `${BASE}/2026`, jefatura, { version: 1, brechas: ['x'] }))
        .estado,
    ).toBe(422);
  });
});

describe('panel de prioridad (RF-24 a RF-26)', () => {
  it('un plan sin actividades deja sin trabajo a todas las unidades de Alto y Crítico', async () => {
    const prioridad = await prioridadDe(2030);
    const obligatorias = prioridad.ranking.filter((u) => u.obligatoria);
    expect(obligatorias.length).toBeGreaterThan(0);
    expect(prioridad.sinActividad.map((u) => u.codigo).sort()).toEqual(
      obligatorias.map((u) => u.codigo).sort(),
    );
    expect(prioridad.sinJustificar).toHaveLength(prioridad.sinActividad.length);
    expect(prioridad.ranking.every((u) => u.mesInicio === null)).toBe(true);
  });

  it('una justificación escrita saca a la unidad de «sin justificar» pero sigue sin actividad', async () => {
    const primera = (await prioridadDe(2030)).sinActividad[0]?.codigo ?? '';
    await entorno.peticion('PATCH', `${BASE}/2030/unidades/${primera}`, jefatura, {
      justificacionSinTrabajo: 'Se audita en 2031 por rotación',
    });
    const prioridad = await prioridadDe(2030);
    expect(prioridad.sinActividad.map((u) => u.codigo)).toContain(primera);
    expect(prioridad.sinJustificar.map((u) => u.codigo)).not.toContain(primera);
    await entorno.peticion('PATCH', `${BASE}/2030/unidades/${primera}`, jefatura, {
      justificacionSinTrabajo: '',
    });
  });

  it('advierte cuando una unidad de menor riesgo empieza antes que una de mayor riesgo (CA-01.7)', async () => {
    await prisma().actividadPlan.deleteMany({ where: { plan: { anio: 2031 } } });
    await agregarActividad(2031, { codigo: 'T1', codigoUnidad: 'U1', meses: [6] }); // U1 es de alto puntaje
    await agregarActividad(2031, { codigo: 'T2', codigoUnidad: 'U9', meses: [1] }); // U9 es de menor puntaje
    const prioridad = await prioridadDe(2031);
    const advertencia = prioridad.advertenciasOrden.find((a) => a.codigoUnidad === 'U1');
    expect(advertencia).toBeDefined();
    expect(advertencia?.anteriores.map((a) => a.codigoUnidad)).toContain('U9');
    expect(prioridad.ranking.find((u) => u.codigo === 'U1')?.mesInicio).toBe(6);
  });
});

describe('aprobar, anular y enviar (RF-17, RF-25, F-01)', () => {
  it('un plan sin actividades responde PLAN_VACIO y sigue en borrador (CA-01.2)', async () => {
    await crearPlanEnBlanco(2035);
    const respuesta = await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, {
      acta: 'CV-052-2035',
    });
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('PLAN_VACIO');
    expect((await obtenerPlan(2035)).estado).toBe('borrador');
  });

  it('exige el número de acta', async () => {
    await agregarActividad(2035, { codigo: 'N1', tipo: 'normativa', meses: [2] });
    const sinActa = await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, {
      acta: '   ',
    });
    expect(sinActa.estado).toBe(400);
    expect((await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, {})).estado).toBe(400);
  });

  it('con unidades de riesgo obligatorio sin actividad ni justificación responde COBERTURA_RIESGO_INCOMPLETA y las lista (CA-01.6)', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, {
      acta: 'CV-052-2035',
    });
    expect(respuesta.estado).toBe(422);
    expect(codigo(respuesta.cuerpo)).toBe('COBERTURA_RIESGO_INCOMPLETA');
    const unidades = (
      respuesta.cuerpo.error.detalles as { unidades: { codigo: string; puntaje: number }[] }
    ).unidades;
    const esperadas = (await prioridadDe(2035)).sinJustificar.map((u) => u.codigo);
    expect(unidades.map((u) => u.codigo).sort()).toEqual(esperadas.sort());
    expect(unidades.length).toBeGreaterThan(0);
    expect((await obtenerPlan(2035)).estado).toBe('borrador');
  });

  it('con actividad o con justificación escrita se aprueba y el historial lo registra (CA-01.3, CA-01.6)', async () => {
    const faltantes = (await prioridadDe(2035)).sinJustificar.map((u) => u.codigo);
    const [conActividad, ...conJustificacion] = faltantes;
    await agregarActividad(2035, { codigo: 'T1', codigoUnidad: conActividad ?? '', meses: [4] });
    for (const unidad of conJustificacion) {
      await entorno.peticion('PATCH', `${BASE}/2035/unidades/${unidad}`, jefatura, {
        justificacionSinTrabajo: `Se programa en 2036 (${unidad})`,
      });
    }
    const respuesta = await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, {
      acta: '  CV-052-2035  ',
    });
    expect(respuesta.estado).toBe(204);

    const plan = await obtenerPlan(2035);
    expect(plan).toMatchObject({ estado: 'aprobado', numeroActaAprobacion: 'CV-052-2035' });
    expect(plan.aprobadoEn).not.toBeNull();

    const historial = await historialDe(2035);
    const aprobacion = historial.find((h) => h.accion === 'plan.aprobado');
    expect(aprobacion).toMatchObject({
      objeto: 'Estado',
      antes: 'Borrador',
      despues: 'Aprobado (acta CV-052-2035)',
      faseBorrador: false,
      nombreActor: 'Paola Vega',
    });
    const justificadas = historial.filter((h) => h.accion === 'plan.cobertura_justificada');
    expect(justificadas).toHaveLength(conJustificacion.length);
    expect(justificadas[0]?.despues).toMatch(/Se programa en 2036/);
  });

  it('el plan aprobado queda bloqueado (CA-01.3)', async () => {
    const plan = await obtenerPlan(2035);
    const edicion = await entorno.peticion('PATCH', `${BASE}/2035`, jefatura, {
      version: plan.version,
      objetivos: ['x'],
    });
    expect(codigo(edicion.cuerpo)).toBe('PLAN_BLOQUEADO');
    const unidad = await entorno.peticion('PATCH', `${BASE}/2035/unidades/U4`, jefatura, {
      impacto: 1,
    });
    expect(codigo(unidad.cuerpo)).toBe('PLAN_BLOQUEADO');
    const horas = await entorno.peticion('PUT', `${BASE}/2035/horas-adicionales`, jefatura, []);
    expect(codigo(horas.cuerpo)).toBe('PLAN_BLOQUEADO');
    const eliminar = await entorno.peticion('DELETE', `${BASE}/2035`, jefatura);
    expect(codigo(eliminar.cuerpo)).toBe('PLAN_BLOQUEADO');
  });

  it('Gerencia ve el plan a partir de su aprobación', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    const { estado, cuerpo } = await entorno.peticion('GET', `${BASE}/2035`, gerencia);
    expect(estado).toBe(200);
    expect((cuerpo.datos as { estado: string }).estado).toBe('aprobado');
  });

  it('no se aprueba dos veces', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, {
      acta: 'OTRA',
    });
    expect(respuesta.estado).toBe(409);
    expect(codigo(respuesta.cuerpo)).toBe('TRANSICION_INVALIDA');
  });

  it('anular la aprobación exige motivo, vuelve a borrador y lo registra', async () => {
    const sinMotivo = await entorno.peticion('POST', `${BASE}/2035/anular-aprobacion`, jefatura, {
      motivo: '  ',
    });
    expect(sinMotivo.estado).toBe(400);

    const respuesta = await entorno.peticion('POST', `${BASE}/2035/anular-aprobacion`, jefatura, {
      motivo: 'El órgano pidió incluir otra unidad',
    });
    expect(respuesta.estado).toBe(204);
    const plan = await obtenerPlan(2035);
    expect(plan).toMatchObject({
      estado: 'borrador',
      numeroActaAprobacion: null,
      aprobadoEn: null,
    });

    const anulacion = (await historialDe(2035)).find((h) => h.accion === 'plan.aprobacion_anulada');
    expect(anulacion).toMatchObject({
      antes: 'Aprobado (acta CV-052-2035)',
      despues: 'Borrador',
      motivo: 'El órgano pidió incluir otra unidad',
    });
    // Vuelve a ser editable.
    expect(
      (
        await entorno.peticion('PATCH', `${BASE}/2035`, jefatura, {
          version: plan.version,
          brechas: ['Cubrir más agencias'],
        })
      ).estado,
    ).toBe(204);
    // Un borrador no tiene aprobación que anular.
    expect(
      codigo(
        (
          await entorno.peticion('POST', `${BASE}/2035/anular-aprobacion`, jefatura, {
            motivo: 'x',
          })
        ).cuerpo,
      ),
    ).toBe('TRANSICION_INVALIDA');
  });

  it('el envío al ente de control exige un plan aprobado y una fecha que no sea futura', async () => {
    const borrador = await entorno.peticion('POST', `${BASE}/2035/envio`, jefatura, {
      enviadoEl: '2026-11-01',
    });
    expect(codigo(borrador.cuerpo)).toBe('TRANSICION_INVALIDA');

    expect(
      (await entorno.peticion('POST', `${BASE}/2035/aprobar`, jefatura, { acta: 'CV-053-2035' }))
        .estado,
    ).toBe(204);
    const futura = await entorno.peticion('POST', `${BASE}/2035/envio`, jefatura, {
      enviadoEl: '2026-11-11',
    });
    expect(futura.estado).toBe(400);
    expect(futura.cuerpo.error.campos).toEqual({ enviadoEl: 'FECHA_FUTURA' });
    expect(
      (await entorno.peticion('POST', `${BASE}/2035/envio`, jefatura, { enviadoEl: '10/11/2026' }))
        .estado,
    ).toBe(400);
  });

  it('registra el envío y avisa si pasó la fecha límite configurada', async () => {
    // El límite de un plan 2035 es el 15/12/2034: el 10/11/2026 está en plazo.
    const enPlazo = await entorno.peticion('POST', `${BASE}/2035/envio`, jefatura, {
      enviadoEl: '2026-11-10',
    });
    expect(enPlazo.estado).toBe(200);
    expect(enPlazo.cuerpo.datos).toEqual({ fueraDePlazo: false });
    const plan = await obtenerPlan(2035);
    expect(plan).toMatchObject({ estado: 'enviado', enviadoEn: '2026-11-10' });
    expect((await historialDe(2035)).find((h) => h.accion === 'plan.enviado')?.despues).toBe(
      'Enviado al ente de control el 2026-11-10',
    );

    // Un plan enviado ya no se anula ni se envía de nuevo.
    expect(
      codigo(
        (
          await entorno.peticion('POST', `${BASE}/2035/anular-aprobacion`, jefatura, {
            motivo: 'x',
          })
        ).cuerpo,
      ),
    ).toBe('TRANSICION_INVALIDA');
    expect(
      codigo(
        (
          await entorno.peticion('POST', `${BASE}/2035/envio`, jefatura, {
            enviadoEl: '2026-11-10',
          })
        ).cuerpo,
      ),
    ).toBe('TRANSICION_INVALIDA');
  });

  it('un envío posterior a la fecha límite configurada se registra y se marca como fuera de plazo', async () => {
    // El plan 2027 vence el dd/mm configurado de 2026; hoy es 10/11/2026.
    await prisma().configuracionAuditoria.update({
      where: { id: 1 },
      data: { fechaLimiteEnvio: '01/11' },
    });
    try {
      expect(
        (await entorno.peticion('POST', `${BASE}/2027/aprobar`, jefatura, { acta: 'CV-070-2026' }))
          .estado,
      ).toBe(204);
      const respuesta = await entorno.peticion('POST', `${BASE}/2027/envio`, jefatura, {
        enviadoEl: '2026-11-05',
      });
      expect(respuesta.estado).toBe(200);
      expect(respuesta.cuerpo.datos).toEqual({ fueraDePlazo: true });
      const envio = (await historialDe(2027)).find((h) => h.accion === 'plan.enviado');
      expect(envio?.despues).toBe(
        'Enviado al ente de control el 2026-11-05 (fuera de la fecha límite)',
      );
    } finally {
      await prisma().configuracionAuditoria.update({
        where: { id: 1 },
        data: { fechaLimiteEnvio: '15/12' },
      });
    }
  });
});

describe('integridad', () => {
  it('el historial del plan no se puede modificar ni borrar', async () => {
    const plan = await prisma().planAuditoria.findFirstOrThrow({ where: { anio: 2035 } });
    await expect(prisma().cambioPlan.deleteMany({ where: { planId: plan.id } })).rejects.toThrow();
    await expect(
      prisma().cambioPlan.updateMany({
        where: { planId: plan.id },
        data: { motivo: 'manipulado' },
      }),
    ).rejects.toThrow();
  });

  it('todas las operaciones dejaron la cadena de la bitácora íntegra', async () => {
    const [verificacion] = await prisma().$queryRaw<
      { valida: boolean }[]
    >`SELECT valida FROM bitacora_verificar()`;
    expect(verificacion?.valida).toBe(true);
  });

  it('las rutas sin sesión responden 401', async () => {
    expect((await entorno.peticion('GET', BASE, nuevaConexion())).estado).toBe(401);
    expect(
      (await entorno.peticion('POST', BASE, nuevaConexion(), { anio: 2045, origen: 'en_blanco' }))
        .estado,
    ).toBe(401);
  });
});
