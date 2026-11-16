import 'reflect-metadata';
import {
  esquemaRespuestaActividad,
  esquemaRespuestaIndicador,
  type RespuestaActividad,
  type RespuestaIndicador,
} from '@sigaud/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type CuerpoRespuesta,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/planes';
const ANIO = 2034;
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;
let auditor: Conexion;
let cargoId: string;

const prisma = () => entorno.baseDatos.prisma;
const codigoError = (cuerpo: CuerpoRespuesta): string => cuerpo.error.codigo;
const ruta = (id: string, accion: string) => `${BASE}/${String(ANIO)}/actividades/${id}/${accion}`;

async function actividades(): Promise<RespuestaActividad[]> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(ANIO)}/actividades`, jefatura);
  return (cuerpo.datos as unknown[]).map((a) => esquemaRespuestaActividad.parse(a));
}
const por = async (codigo: string) => {
  const encontrada = (await actividades()).find((a) => a.codigo === codigo);
  if (!encontrada) throw new Error(`No está ${codigo}`);
  return encontrada;
};
const iniciar = (id: string, conexion: Conexion, cambios: object = {}) =>
  entorno.peticion('POST', ruta(id, 'iniciar'), conexion, {
    referenciaPrograma: 'Programa de auditoría 2034.pdf',
    cargoNotificadoId: cargoId,
    independencia: true,
    ...cambios,
  });
async function indicadores(): Promise<RespuestaIndicador[]> {
  const { cuerpo } = await entorno.peticion('GET', `${BASE}/${String(ANIO)}/indicadores`, jefatura);
  return (cuerpo.datos as unknown[]).map((i) => esquemaRespuestaIndicador.parse(i));
}
const indicador = async (clave: string) => {
  const encontrado = (await indicadores()).find((i) => i.clave === clave);
  if (!encontrado) throw new Error(`No está el indicador ${clave}`);
  return encontrado;
};
async function historial() {
  const plan = await prisma().planAuditoria.findFirstOrThrow({
    where: { anio: ANIO, eliminadoEn: null },
  });
  return prisma().cambioPlan.findMany({
    where: { planId: plan.id },
    orderBy: [{ ocurridoEn: 'asc' }, { secuencia: 'asc' }],
  });
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('amolina');
  cargoId = (await prisma().cargo.findFirstOrThrow({ where: { eliminadoEn: null } })).id;
  expect(
    (await entorno.peticion('POST', BASE, jefatura, { anio: ANIO, origen: 'en_blanco' })).estado,
  ).toBe(201);
  const a1 = (
    await prisma().integranteEquipoAuditoria.findUniqueOrThrow({ where: { codigo: 'A1' } })
  ).id;
  const crear = async (cuerpo: object) => {
    const r = await entorno.peticion(
      'POST',
      `${BASE}/${String(ANIO)}/actividades`,
      jefatura,
      cuerpo,
    );
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  };
  // Cuatro trabajos, con horas planificadas conocidas.
  for (const nombre of ['Trabajo uno', 'Trabajo dos', 'Trabajo tres', 'Trabajo cuatro']) {
    await crear({
      nombre,
      tipo: 'continua',
      meses: [3],
      horas: [{ integranteId: a1, horas: 100 }],
    });
  }
  await crear({
    nombre: 'Auditoría de crédito',
    tipo: 'basada_en_riesgo',
    codigoUnidad: 'U1',
    meses: [4],
  });
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('plan en borrador', () => {
  it('no se ejecuta nada hasta que el plan esté aprobado', async () => {
    const actividad = await por('C1');
    const respuesta = await iniciar(actividad.id, jefatura);
    expect(respuesta.estado).toBe(409);
    expect(codigoError(respuesta.cuerpo)).toBe('TRANSICION_INVALIDA');
  });

  it('se aprueba el plan para probar la ejecución', async () => {
    const jefe = await prisma().usuario.findFirstOrThrow({ where: { nombreUsuario: 'pvega' } });
    await prisma().planAuditoria.updateMany({
      where: { anio: ANIO, eliminadoEn: null },
      data: {
        estado: 'aprobado',
        numeroActaAprobacion: 'CV-001-2034',
        aprobadoEn: new Date(),
        aprobadoPor: jefe.id,
      },
    });
  });
});

describe('acceso', () => {
  it('las áreas para notificar las ven quienes inician trabajos, no Gerencia ni el Auditado', async () => {
    const { estado, cuerpo } = await entorno.peticion('GET', '/api/v1/cargos', auditor);
    expect(estado).toBe(200);
    expect((cuerpo.datos as { id: string; area: string }[]).some((c) => c.id === cargoId)).toBe(
      true,
    );
    for (const usuario of ['gerencia', 'crios', 'admin']) {
      const conexion = await entorno.ingresar(usuario);
      expect((await entorno.peticion('GET', '/api/v1/cargos', conexion)).estado, usuario).toBe(403);
    }
  });

  it('aprobar o devolver el programa es solo de la Jefatura', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    expect((await entorno.peticion('POST', ruta(id, 'iniciar/aprobar'), auditor)).estado).toBe(403);
    expect(
      (await entorno.peticion('POST', ruta(id, 'iniciar/devolver'), auditor, { nota: 'x' })).estado,
    ).toBe(403);
  });
});

describe('iniciar un trabajo (F-02)', () => {
  it('con un posible conflicto de independencia no se puede iniciar', async () => {
    const actividad = await por('C1');
    const respuesta = await iniciar(actividad.id, auditor, { independencia: false });
    expect(respuesta.estado).toBe(422);
    expect(codigoError(respuesta.cuerpo)).toBe('INDEPENDENCIA_NO_DECLARADA');
    expect((await por('C1')).estado).toBe('planificada');
  });

  it('el área a notificar debe existir', async () => {
    const actividad = await por('C1');
    const respuesta = await iniciar(actividad.id, auditor, {
      cargoNotificadoId: '00000000-0000-4000-8000-000000000000',
    });
    expect(respuesta.estado).toBe(400);
    expect(respuesta.cuerpo.error.campos).toMatchObject({ cargoNotificadoId: 'NO_EXISTE' });
  });

  it('lo que inicia un Auditor queda por aprobar, con el programa y el área registrados', async () => {
    const actividad = await por('C1');
    const respuesta = await iniciar(actividad.id, auditor);
    expect(respuesta.estado).toBe(200);
    expect(respuesta.cuerpo.datos).toEqual({ estado: 'inicio_por_aprobar' });

    const iniciada = await por('C1');
    expect(iniciada).toMatchObject({
      estado: 'inicio_por_aprobar',
      inicio: {
        referenciaPrograma: 'Programa de auditoría 2034.pdf',
        declaradaPor: 'Andrés Molina',
        aprobadoPor: null,
      },
    });
    expect(iniciada.inicio?.cargoNotificado).toEqual(expect.any(String));
    const filas = (await historial()).filter((c) => c.accion === 'actividad.iniciada');
    expect(filas.map((f) => f.objeto).sort()).toEqual([
      'Actividad C1 · estado',
      'Actividad C1 · programa de auditoría',
    ]);
    expect(filas.find((f) => f.objeto.endsWith('estado'))).toMatchObject({
      antes: 'planificada',
      despues: 'inicio_por_aprobar',
      faseBorrador: false,
    });
  });

  it('no se puede iniciar dos veces', async () => {
    const actividad = await por('C1');
    const otra = await iniciar(actividad.id, auditor);
    expect(otra.estado).toBe(409);
    expect(codigoError(otra.cuerpo)).toBe('TRANSICION_INVALIDA');
  });

  it('la Jefatura aprueba el programa y el trabajo pasa a ejecución', async () => {
    const actividad = await por('C1');
    expect(
      (await entorno.peticion('POST', ruta(actividad.id, 'iniciar/aprobar'), jefatura)).estado,
    ).toBe(204);
    expect(await por('C1')).toMatchObject({
      estado: 'en_ejecucion',
      inicio: { aprobadoPor: 'Paola Vega' },
    });
  });

  it('lo que inicia la Jefatura no necesita aprobación', async () => {
    const actividad = await por('C2');
    const respuesta = await iniciar(actividad.id, jefatura);
    expect(respuesta.cuerpo.datos).toEqual({ estado: 'en_ejecucion' });
    expect((await por('C2')).inicio?.aprobadoPor).toBe('Paola Vega');
  });

  it('si la Jefatura devuelve el programa, vuelve a planificada con la nota y se puede reiniciar', async () => {
    const actividad = await por('C3');
    await iniciar(actividad.id, auditor);
    const sinNota = await entorno.peticion(
      'POST',
      ruta(actividad.id, 'iniciar/devolver'),
      jefatura,
      {},
    );
    expect(sinNota.estado).toBe(400);
    expect(
      (
        await entorno.peticion('POST', ruta(actividad.id, 'iniciar/devolver'), jefatura, {
          nota: 'Falta el alcance',
        })
      ).estado,
    ).toBe(204);
    expect(await por('C3')).toMatchObject({
      estado: 'planificada',
      inicio: { notaDevolucion: 'Falta el alcance', aprobadoPor: null },
    });
    const devuelto = (await historial()).find((f) => f.accion === 'actividad.programa_devuelto');
    expect(devuelto).toMatchObject({ motivo: 'Falta el alcance', despues: 'planificada' });

    expect(
      (await iniciar(actividad.id, auditor, { referenciaPrograma: 'Programa v2.pdf' })).estado,
    ).toBe(200);
    expect((await por('C3')).inicio).toMatchObject({
      referenciaPrograma: 'Programa v2.pdf',
      notaDevolucion: null,
    });
  });

  it('nadie aprueba su propio programa', async () => {
    // Un programa declarado por la propia Jefatura y dejado por aprobar, como podría ocurrir al reasignar.
    const actividad = await por('C4');
    await iniciar(actividad.id, auditor);
    const jefe = await prisma().usuario.findFirstOrThrow({ where: { nombreUsuario: 'pvega' } });
    await prisma().inicioActividad.updateMany({
      where: { actividadId: actividad.id },
      data: { independenciaDeclaradaPor: jefe.id },
    });
    const respuesta = await entorno.peticion(
      'POST',
      ruta(actividad.id, 'iniciar/aprobar'),
      jefatura,
    );
    expect(respuesta.estado).toBe(403);
    expect(codigoError(respuesta.cuerpo)).toBe('VIOLACION_SEGREGACION');
  });

  it('un trabajo con un cambio por aprobar no se inicia', async () => {
    const actividad = await por('U1');
    const pedido = await entorno.peticion(
      'POST',
      `${BASE}/${String(ANIO)}/solicitudes-cambio`,
      auditor,
      {
        tipo: 'modificar',
        actividadId: actividad.id,
        motivo: 'Ajuste',
        datos: { objetivo: 'Nuevo objetivo' },
      },
    );
    expect(pedido.estado).toBe(201);
    const respuesta = await iniciar(actividad.id, jefatura);
    expect(respuesta.estado).toBe(422);
    expect(codigoError(respuesta.cuerpo)).toBe('CAMBIO_PENDIENTE');
  });
});

describe('cerrar, reabrir y revertir', () => {
  it('cerrar pide las horas reales y deja el trabajo ejecutado', async () => {
    const actividad = await por('C1');
    expect(
      (await entorno.peticion('POST', ruta(actividad.id, 'cerrar'), auditor, { horasReales: -1 }))
        .estado,
    ).toBe(400);
    const respuesta = await entorno.peticion('POST', ruta(actividad.id, 'cerrar'), auditor, {
      horasReales: 130,
      diasTrabajoCampo: 12,
    });
    expect(respuesta.estado).toBe(204);
    expect(await por('C1')).toMatchObject({
      estado: 'ejecutada',
      horasReales: 130,
      diasTrabajoCampo: 12,
    });
    const filas = (await historial()).filter((f) => f.accion === 'actividad.cerrada');
    expect(filas.find((f) => f.objeto.endsWith('horas reales'))?.despues).toBe('130 h');
  });

  it('no se cierra lo que no está en ejecución, ni con un informe que no existe', async () => {
    const planificada = await por('C4');
    const mal = await entorno.peticion('POST', ruta(planificada.id, 'cerrar'), auditor, {
      horasReales: 10,
    });
    expect(mal.estado).toBe(409);
    const enEjecucion = await por('C2');
    const informe = await entorno.peticion('POST', ruta(enEjecucion.id, 'cerrar'), auditor, {
      horasReales: 10,
      informeId: '00000000-0000-4000-8000-000000000000',
    });
    expect(informe.estado).toBe(400);
    expect(informe.cuerpo.error.campos).toMatchObject({ informeId: 'NO_EXISTE' });
  });

  it('reabrir devuelve el trabajo a ejecución y borra las horas reales', async () => {
    const actividad = await por('C1');
    const respuesta = await entorno.peticion('POST', ruta(actividad.id, 'reabrir'), auditor, {
      motivo: 'Faltaba una revisión',
    });
    expect(respuesta.estado).toBe(204);
    expect(await por('C1')).toMatchObject({ estado: 'en_ejecucion', horasReales: null });
    const fila = (await historial()).find(
      (f) => f.accion === 'actividad.reabierta' && f.objeto.endsWith('estado'),
    );
    expect(fila).toMatchObject({
      antes: 'ejecutada',
      despues: 'en_ejecucion',
      motivo: 'Faltaba una revisión',
    });
    expect((await entorno.peticion('POST', ruta(actividad.id, 'reabrir'), auditor)).estado).toBe(
      409,
    );
  });

  it('revertir el inicio devuelve el trabajo a planificada y borra el inicio', async () => {
    const actividad = await por('C2');
    expect(
      (await entorno.peticion('POST', ruta(actividad.id, 'revertir-inicio'), auditor)).estado,
    ).toBe(204);
    expect(await por('C2')).toMatchObject({ estado: 'planificada', inicio: null });
    expect(
      (await entorno.peticion('POST', ruta(actividad.id, 'revertir-inicio'), auditor)).estado,
    ).toBe(409);
  });
});

describe('indicadores del plan (RF-21)', () => {
  it('cumplimiento = trabajos ejecutados / vigentes, y cumple o no la meta', async () => {
    // Se cierra C1 de nuevo: 1 de 5 trabajos ejecutados.
    const c1 = await por('C1');
    await entorno.peticion('POST', ruta(c1.id, 'cerrar'), auditor, { horasReales: 110 });
    const cumplimiento = await indicador('cumplimiento');
    expect(cumplimiento).toMatchObject({
      tipo: 'automatico',
      valor: 20,
      detalle: '1 de 5 trabajos',
      cumple: false,
      operador: '>=',
      meta: 90,
    });
  });

  it('desviación de horas = suma de |reales − planificadas| por trabajo / planificadas, sobre lo ejecutado', async () => {
    const desviacion = await indicador('desviacion_horas');
    expect(desviacion).toMatchObject({
      valor: 10,
      detalle: '10 h de desvío (en valor absoluto) sobre 100 h planificadas; 110 h reales',
      cumple: true,
      operador: '<=',
    });
  });

  it('cobertura: unidades del nivel más alto con un trabajo ejecutado', async () => {
    const antes = await indicador('cobertura');
    expect(antes.valor).toBe(0);
    expect(antes.detalle).toMatch(/^0 de \d+ unidades de nivel /);
    expect(antes.cumple).toBe(false);
  });

  it('los que dependen de informes, hallazgos o fechas de entrega salen sin dato, con el motivo', async () => {
    expect(await indicador('informes_30_dias')).toMatchObject({
      valor: null,
      cumple: null,
      sinDato: 'requiere_informes',
    });
    expect(await indicador('recomendaciones_en_plazo')).toMatchObject({
      valor: null,
      sinDato: 'requiere_hallazgos',
    });
    expect(await indicador('normativas_a_tiempo')).toMatchObject({
      valor: null,
      sinDato: 'sin_calculo',
    });
  });

  it('un indicador manual lo registra la Jefatura y se compara con su meta', async () => {
    await prisma().definicionIndicador.create({
      data: {
        clave: 'personalizado_1',
        nombre: 'Satisfacción de los auditados',
        criterio: 'Encuestas con nota 4 o más',
        operador: '>=',
        meta: 80,
        tipo: 'manual',
      },
    });
    expect(await indicador('personalizado_1')).toMatchObject({
      valor: null,
      sinDato: 'sin_registro',
      tipo: 'manual',
    });

    expect(
      (
        await entorno.peticion(
          'PUT',
          `${BASE}/${String(ANIO)}/indicadores/personalizado_1`,
          auditor,
          { valor: 85 },
        )
      ).estado,
    ).toBe(403);
    const respuesta = await entorno.peticion(
      'PUT',
      `${BASE}/${String(ANIO)}/indicadores/personalizado_1`,
      jefatura,
      {
        valor: 85,
      },
    );
    expect(respuesta.estado).toBe(204);
    expect(await indicador('personalizado_1')).toMatchObject({
      valor: 85,
      cumple: true,
      sinDato: null,
    });

    await entorno.peticion('PUT', `${BASE}/${String(ANIO)}/indicadores/personalizado_1`, jefatura, {
      valor: 70,
    });
    expect((await indicador('personalizado_1')).cumple).toBe(false);
    const filas = (await historial()).filter((f) => f.accion === 'indicador.registrado');
    expect(filas.map((f) => [f.antes, f.despues])).toEqual([
      ['—', '85'],
      ['85', '70'],
    ]);
  });

  it('un indicador automático no se edita a mano; uno inexistente es 404', async () => {
    const automatico = await entorno.peticion(
      'PUT',
      `${BASE}/${String(ANIO)}/indicadores/cumplimiento`,
      jefatura,
      {
        valor: 100,
      },
    );
    expect(automatico.estado).toBe(400);
    expect(automatico.cuerpo.error.campos).toMatchObject({ clave: 'NO_EDITABLE' });
    const inexistente = await entorno.peticion(
      'PUT',
      `${BASE}/${String(ANIO)}/indicadores/no_existe`,
      jefatura,
      {
        valor: 1,
      },
    );
    expect(inexistente.estado).toBe(404);
  });

  it('Gerencia ve los indicadores de un plan aprobado', async () => {
    const gerencia = await entorno.ingresar('gerencia');
    expect(
      (await entorno.peticion('GET', `${BASE}/${String(ANIO)}/indicadores`, gerencia)).estado,
    ).toBe(200);
    expect((await entorno.peticion('GET', `${BASE}/2027/indicadores`, gerencia)).estado).toBe(404);
  });
});
