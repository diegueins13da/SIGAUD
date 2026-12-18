import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RespuestaTablero, RespuestaVistaHallazgos } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/tablero';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let gerencia: Conexion;
let consejo: Conexion;
let area: Conexion;
let informeId: string;
let cargoId: string;
const hallazgos: { id: string; codigo: string }[] = [];

const prisma = () => entorno.baseDatos.prisma;

async function tablero(conexion: Conexion, consulta = ''): Promise<RespuestaTablero> {
  const respuesta = await entorno.peticion('GET', `${RUTA}${consulta}`, conexion);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuesta.cuerpo.datos as RespuestaTablero;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  gerencia = await entorno.ingresar('gerencia');
  consejo = await entorno.ingresar('consejo');
  area = await entorno.ingresar('crios');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  cargoId = (
    await prisma().titularCargo.findFirstOrThrow({ where: { usuarioId: usuario.id, hasta: null } })
  ).cargoId;
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('acceso al dashboard (RF-80)', () => {
  it('exige sesión y el permiso «tablero.ver»: el área auditada no lo tiene', async () => {
    expect((await entorno.peticion('GET', RUTA, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', RUTA, area)).estado).toBe(403);
    for (const conexion of [auditor, jefatura, gerencia, consejo]) {
      expect((await entorno.peticion('GET', RUTA, conexion)).estado).toBe(200);
    }
  });

  it('un origen que no existe se rechaza', async () => {
    const respuesta = await entorno.peticion('GET', `${RUTA}?origen=XYZ`, gerencia);
    expect(respuesta.estado).toBe(400);
  });
});

/** El indicador clave del tablero con esa clave. */
function clave(tablero: RespuestaTablero, nombre: string) {
  const encontrado = tablero.indicadores.find((fila) => fila.clave === nombre);
  if (!encontrado) throw new Error(`Falta el indicador ${nombre}`);
  return encontrado;
}

describe('cifras del dashboard', () => {
  let antes: RespuestaTablero;

  beforeAll(async () => {
    antes = await tablero(gerencia);
    const informe = await entorno.peticion('POST', '/api/v1/informes', auditor, {
      asunto: 'Informe para probar el dashboard',
      origen: 'INT',
    });
    informeId = (informe.cuerpo.datos as { id: string }).id;
    for (const [titulo, riesgo] of [
      ['Hallazgo alto', 'alto'],
      ['Hallazgo medio', 'medio'],
      ['Hallazgo bajo', 'bajo'],
    ] as const) {
      const respuesta = await entorno.peticion('POST', '/api/v1/hallazgos', auditor, {
        informeId,
        titulo,
        condicion: 'Condición',
        criterio: 'Criterio',
        causaRaiz: 'Causa',
        recomendacion: 'Recomendación',
        riesgo,
        cargoId,
        entregable: 'Entregable',
      });
      hallazgos.push(respuesta.cuerpo.datos as { id: string; codigo: string });
    }
    // Un informe sin emitir no cuenta: la Gerencia solo ve lo emitido.
    expect(clave(await tablero(gerencia), 'abiertos').valor).toBe(clave(antes, 'abiertos').valor);
    await entorno.peticion('PUT', `/api/v1/informes/${informeId}/reunion-cierre`, auditor, {
      realizadaEl: '2027-03-09',
      numeroActa: 'ACTA-1',
      asistentes: '',
      respuestaEscrita: true,
    });
    await entorno.peticion('POST', `/api/v1/informes/${informeId}/enviar-revision`, auditor, {});
    const emision = await entorno.peticion(
      'POST',
      `/api/v1/informes/${informeId}/emitir`,
      jefatura,
      {},
    );
    expect(emision.estado, JSON.stringify(emision.cuerpo)).toBe(204);
  });

  it('trae los seis indicadores clave, cada uno con su unidad, y el semáforo solo donde hay meta', async () => {
    const despues = await tablero(gerencia);
    expect(despues.indicadores.map((fila) => fila.clave)).toEqual([
      'abiertos',
      'vencidos',
      'cumplimiento_fechas',
      'paar_a_la_fecha',
      'decisiones_estancadas',
      'riesgos_por_conocer',
    ]);
    // Las metas salen de los indicadores que la cooperativa configuró (RF-94), no del código.
    expect(clave(despues, 'cumplimiento_fechas')).toMatchObject({
      unidad: 'porcentaje',
      meta: 80,
      operador: '>=',
    });
    expect(clave(despues, 'abiertos')).toMatchObject({ meta: null, semaforo: 'sin_meta' });
    expect(['verde', 'amarillo', 'rojo', 'sin_dato']).toContain(
      clave(despues, 'cumplimiento_fechas').semaforo,
    );
    expect(despues.hoy).toBe('2027-03-10');
  });

  it('al emitir, los tres hallazgos suman a los abiertos y a la serie del mes', async () => {
    const despues = await tablero(gerencia);
    expect(clave(despues, 'abiertos').valor).toBe((clave(antes, 'abiertos').valor ?? 0) + 3);
    // La serie son seis meses terminando en el de hoy; el último punto cuenta lo abierto hoy.
    expect(despues.serieAbiertos).toHaveLength(6);
    expect(despues.serieAbiertos.at(-1)?.mes).toBe('2027-03');
  });

  it('el filtro por origen separa lo interno de lo externo', async () => {
    const internos = await tablero(gerencia, '?origen=INT');
    const externos = await tablero(gerencia, '?origen=INF');
    const todos = await tablero(gerencia);
    expect(internos.origen).toBe('INT');
    expect(externos.origen).toBe('INF');
    expect(todos.origen).toBeNull();
    expect(
      (clave(internos, 'abiertos').valor ?? 0) + (clave(externos, 'abiertos').valor ?? 0),
    ).toBe(clave(todos, 'abiertos').valor);
    expect(clave(internos, 'abiertos').valor).toBeGreaterThanOrEqual(3);
  });

  it('un hallazgo que espera una decisión aparece en los cuellos de botella con los días que lleva', async () => {
    const [primero] = hallazgos;
    if (!primero) throw new Error('Faltan hallazgos');
    const antesDeResponder = await tablero(gerencia);
    await entorno.peticion('POST', `/api/v1/hallazgos/${primero.id}/respuesta`, area, {
      postura: 'acepta',
      accion: 'Asignar un revisor',
      ejecutor: 'Contador General',
      fechaPropuesta: '2027-05-01',
    });
    const respondido = await tablero(gerencia);
    expect(respondido.decisiones.total).toBe(antesDeResponder.decisiones.total + 1);
    const fila = respondido.decisiones.porEstado.find(
      (e) => e.estado === 'plan_por_aprobar_auditor',
    );
    expect(fila?.cantidad).toBeGreaterThanOrEqual(1);
    // Los movimientos del hallazgo llevan la hora real de la base y «hoy» del reloj de la prueba es posterior.
    expect(respondido.decisiones.masAntiguoDias).toBeGreaterThan(respondido.decisiones.umbralDias);
    expect(clave(respondido, 'decisiones_estancadas').valor).toBeGreaterThanOrEqual(1);
    expect(clave(respondido, 'decisiones_estancadas').atencion).toBe(true);
  });

  it('un hallazgo con plan cuyo plazo pasó cuenta como vencido, entra en el tramo de su atraso y es exigible', async () => {
    const [primero] = hallazgos;
    if (!primero) throw new Error('Faltan hallazgos');
    await entorno.peticion('POST', `/api/v1/hallazgos/${primero.id}/plan-accion/aprobar`, auditor);
    const base = await tablero(gerencia);
    await prisma().hallazgo.update({
      where: { id: primero.id },
      data: { fechaCompromiso: new Date('2027-01-05T00:00:00Z') },
    });
    const vencido = await tablero(gerencia);
    expect(clave(vencido, 'vencidos').valor).toBe((clave(base, 'vencidos').valor ?? 0) + 1);
    expect(clave(vencido, 'vencidos').atencion).toBe(true);
    const tramo = (t: RespuestaTablero, nombre: string) =>
      t.antiguedad.find((fila) => fila.tramo === nombre)?.cantidad ?? 0;
    // 5 de enero → 10 de marzo: 64 días de atraso.
    expect(tramo(vencido, '61_90')).toBe(tramo(base, '61_90') + 1);
    expect(vencido.porCargo[0]?.vencidos).toBeGreaterThanOrEqual(1);
    // Con su fecha ya cumplida y sin cerrar, es exigible y no se cumplió.
    const antesBase = clave(base, 'cumplimiento_fechas').base?.total ?? 0;
    expect(clave(vencido, 'cumplimiento_fechas').base?.total).toBe(antesBase + 1);
  });

  it('sin un plan del año aprobado o enviado, el avance del PAAR no inventa un porcentaje', async () => {
    const respuesta = await tablero(gerencia);
    expect(respuesta.paar).toBeNull();
    expect(clave(respuesta, 'paar_a_la_fecha')).toMatchObject({
      valor: null,
      semaforo: 'sin_dato',
      meta: 90,
    });
  });
});

describe('satisfacción del auditado (Q-05)', () => {
  it('no se publica con menos respuestas que el mínimo y sí con el mínimo', async () => {
    await prisma().encuesta.deleteMany({});
    const cargos = await prisma().cargo.findMany({ take: 3, orderBy: { area: 'asc' } });
    const respuestas = [
      { claridad: 5, utilidad: 4, conducta: 5 },
      { claridad: 4, utilidad: 4, conducta: 4 },
      { claridad: 3, utilidad: 5, conducta: 4 },
    ];
    for (const [indice, respuesta] of respuestas.entries()) {
      const cargo = cargos[indice];
      if (!cargo) throw new Error('Faltan cargos');
      await prisma().encuesta.create({
        data: { informeId, cargoId: cargo.id, ...respuesta, respondidaEn: new Date() },
      });
      const parcial = (await tablero(gerencia)).satisfaccion;
      if (indice < 2) {
        expect(parcial).toMatchObject({
          respuestas: indice + 1,
          claridad: null,
          utilidad: null,
          conducta: null,
        });
      } else {
        expect(parcial).toMatchObject({
          respuestas: 3,
          minimoParaPublicar: 3,
          claridad: 4,
          utilidad: 4.3,
          conducta: 4.3,
        });
      }
    }
  });
});

describe('seguimiento de informes (vista de informes)', () => {
  it('los acuses pendientes salen de las distribuciones de los informes emitidos', async () => {
    const respuesta = await tablero(gerencia);
    const distribuciones = await prisma().distribucionInforme.findMany({
      where: { informe: { estado: 'emitido', eliminadoEn: null } },
    });
    expect(respuesta.acuses.total).toBe(distribuciones.length);
    expect(respuesta.acuses.pendientes).toBe(
      distribuciones.filter((fila) => fila.acuseEn === null).length,
    );
  });

  it('los informes sin emitir solo los ve quien trabaja los borradores', async () => {
    expect((await tablero(gerencia)).informesEnProceso).toBeNull();
    expect((await tablero(consejo)).informesEnProceso).toBeNull();
    const enProceso = await prisma().informeAuditoria.count({
      where: { estado: { not: 'emitido' }, eliminadoEn: null },
    });
    for (const conexion of [auditor, jefatura]) {
      const resumen = (await tablero(conexion)).informesEnProceso;
      expect(resumen?.total).toBe(enProceso);
    }
  });
});

describe('vista de hallazgos (H2 a H7)', () => {
  const RUTA_VISTA = `${RUTA}/hallazgos`;

  it('exige sesión y el permiso «tablero.ver»: el área auditada no la ve', async () => {
    expect((await entorno.peticion('GET', RUTA_VISTA, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', RUTA_VISTA, area)).estado).toBe(403);
    for (const conexion of [auditor, jefatura, gerencia, consejo]) {
      expect((await entorno.peticion('GET', RUTA_VISTA, conexion)).estado).toBe(200);
    }
    expect((await entorno.peticion('GET', `${RUTA_VISTA}?origen=XYZ`, gerencia)).estado).toBe(400);
  });

  it('reparte los hallazgos por estado y por riesgo, y los totales suman lo mismo que la lista (ADR-103)', async () => {
    const datos = (await entorno.peticion('GET', RUTA_VISTA, gerencia)).cuerpo
      .datos as RespuestaVistaHallazgos;
    const total = await prisma().hallazgo.count({
      where: { eliminadoEn: null, informe: { estado: 'emitido', eliminadoEn: null } },
    });
    expect(datos.distribucion.porEstado.reduce((suma, fila) => suma + fila.total, 0)).toBe(total);
    expect(datos.distribucion.porRiesgo.reduce((suma, fila) => suma + fila.total, 0)).toBe(total);
  });

  it('trae las cifras con sus parámetros de la configuración y la cantidad de casos de cada una', async () => {
    const respuesta = await entorno.peticion('GET', RUTA_VISTA, gerencia);
    const datos = respuesta.cuerpo.datos as RespuestaVistaHallazgos;
    expect(datos.minimoDeCasos).toBe(3);
    expect(datos.parametros.plazoDeCierre).toEqual({ alto: 90, medio: 180, bajo: 365 });
    expect(datos.parametros.diasParaResponder).toBe(10);
    expect(datos.parametros.metaCumplimiento).toBe(80);
    expect(datos.cierre.map((fila) => fila.riesgo)).toEqual(['alto', 'medio', 'bajo']);
    const hallazgos = await prisma().hallazgo.count({
      where: { eliminadoEn: null, informe: { estado: 'emitido', eliminadoEn: null } },
    });
    const abiertos = datos.concentracion.reduce((suma, fila) => suma + fila.total, 0);
    expect(abiertos).toBeLessThanOrEqual(hallazgos);
    expect(datos.reincidencia.total).toBe(hallazgos);
    for (const fila of datos.respuesta) expect(fila.suficiente).toBe(fila.casos >= 3);
  });

  it('el plazo de cierre y los días para responder cambian con la configuración, sin tocar el código', async () => {
    await prisma().configuracionAuditoria.update({ where: { id: 1 }, data: { plazoDiasAlto: 30 } });
    await prisma().reglaAlerta.update({
      where: { clave: 'sin_plan_despues_de' },
      data: { dias: 3 },
    });
    const datos = (await entorno.peticion('GET', RUTA_VISTA, gerencia)).cuerpo
      .datos as RespuestaVistaHallazgos;
    expect(datos.parametros.plazoDeCierre.alto).toBe(30);
    expect(datos.parametros.diasParaResponder).toBe(3);
    expect(datos.cierre.find((fila) => fila.riesgo === 'alto')?.plazoMaximo).toBe(30);
  });
});

describe('lo que conviene atender (críticos, próximos, informes y cobertura)', () => {
  it('los críticos y los próximos salen de los hallazgos emitidos y vienen ordenados', async () => {
    const datos = await tablero(gerencia);
    const { criticos, proximos } = datos.accion;
    expect(criticos.filas.length).toBeLessThanOrEqual(8);
    expect(criticos.total).toBeGreaterThanOrEqual(criticos.filas.length);
    // Lo vencido va antes que lo que todavía no venció.
    const motivos = criticos.filas.map((fila) => fila.motivo === 'vencido');
    expect(motivos).toEqual([...motivos].sort((a, b) => Number(b) - Number(a)));
    for (const fila of criticos.filas.filter((c) => c.motivo === 'vencido')) {
      expect(fila.diasVencido).toBeGreaterThan(0);
    }
    expect(proximos.ventanaDias).toBe(30);
    const dias = proximos.filas.map((fila) => fila.diasRestantes);
    expect(dias).toEqual([...dias].sort((a, b) => a - b));
    for (const fila of proximos.filas) expect(fila.diasRestantes).toBeGreaterThanOrEqual(0);
  });

  it('el avance por informe cuenta solo informes con algo pendiente y los suma bien', async () => {
    const datos = await tablero(gerencia);
    for (const informe of datos.porInforme) {
      expect(informe.cerrados + informe.vencidos + informe.enCurso).toBe(informe.total);
      expect(informe.total - informe.cerrados).toBeGreaterThan(0);
    }
  });

  it('la cobertura del PAAR reparte las unidades de cada nivel sin perder ni repetir ninguna', async () => {
    const datos = await tablero(gerencia);
    // Sin un plan aprobado o enviado del año en curso no hay cobertura que mostrar.
    if (datos.cobertura === null) return;
    expect(datos.cobertura.niveles.length).toBeGreaterThan(0);
    for (const nivel of datos.cobertura.niveles) {
      expect(nivel.ejecutadas + nivel.programadas + nivel.sinTrabajo).toBe(nivel.unidades);
    }
  });
});
