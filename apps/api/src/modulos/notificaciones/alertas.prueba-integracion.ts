import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';
import { AlertasServicio } from './alertas.servicio.js';

const HALLAZGOS = '/api/v1/hallazgos';
const INFORMES = '/api/v1/informes';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let alertas: AlertasServicio;
let cargoDelArea: string;
let conPlan: { id: string; codigo: string };
let sinPlan: { id: string; codigo: string };

const prisma = () => entorno.baseDatos.prisma;

const mensajes = (filtro: string) =>
  prisma().mensajeSalida.findMany({
    where: { asunto: { contains: filtro } },
    orderBy: { creadoEn: 'asc' },
    select: { asunto: true, destinatarios: true, conCopia: true, html: true },
  });

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  alertas = entorno.aplicacion.get(AlertasServicio);
  const auditor: Conexion = await entorno.ingresar('amolina');
  const jefatura: Conexion = await entorno.ingresar('pvega');
  const area: Conexion = await entorno.ingresar('crios');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  const titular = await prisma().titularCargo.findFirstOrThrow({
    where: { usuarioId: usuario.id, hasta: null },
  });
  cargoDelArea = titular.cargoId;
  await prisma().titularCargo.update({
    where: { id: titular.id },
    data: { correoTitular: 'titular.area@coac.test' },
  });

  const informe = await entorno.peticion('POST', INFORMES, auditor, {
    asunto: 'Informe para probar las alertas',
    origen: 'INT',
  });
  const informeId = (informe.cuerpo.datos as { id: string }).id;
  const crear = async (titulo: string) => {
    const respuesta = await entorno.peticion('POST', HALLAZGOS, auditor, {
      informeId,
      titulo,
      condicion: 'Condición',
      criterio: 'Criterio',
      causaRaiz: 'Causa',
      recomendacion: 'Recomendación',
      riesgo: 'medio',
      cargoId: cargoDelArea,
      entregable: 'Entregable',
    });
    return respuesta.cuerpo.datos as { id: string; codigo: string };
  };
  conPlan = await crear('Hallazgo con plan aprobado');
  sinPlan = await crear('Hallazgo sin plan');
  await entorno.peticion('PUT', `${INFORMES}/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  await entorno.peticion('POST', `${INFORMES}/${informeId}/enviar-revision`, auditor, {});
  await entorno.peticion('POST', `${INFORMES}/${informeId}/emitir`, jefatura, {});
  await entorno.peticion('POST', `${HALLAZGOS}/${conPlan.id}/respuesta`, area, {
    postura: 'acepta',
    accion: 'Asignar un revisor',
    ejecutor: 'Contador General',
    fechaPropuesta: '2027-05-01',
  });
  const aprobado = await entorno.peticion(
    'POST',
    `${HALLAZGOS}/${conPlan.id}/plan-accion/aprobar`,
    auditor,
  );
  expect(aprobado.estado, JSON.stringify(aprobado.cuerpo)).toBe(204);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('alertas diarias (RF-70)', () => {
  it('no avisa de lo que todavía no corresponde', async () => {
    await alertas.ejecutarDiarias();
    // Las alertas llevan «Hallazgo <código>:» en el asunto; los avisos de decisiones (plan aprobado…) son otros.
    expect(await mensajes(`Hallazgo ${sinPlan.codigo}:`)).toHaveLength(0);
    expect(await mensajes(`Hallazgo ${conPlan.codigo}:`)).toHaveLength(0);
  });

  it('avisa del hallazgo sin plan a los 10 días de la emisión, una sola vez', async () => {
    reloj.avanzarDias(10);
    const primera = await alertas.ejecutarDiarias();
    expect(primera.sin_plan_despues_de).toBeGreaterThanOrEqual(1);
    const avisos = await mensajes(`Hallazgo ${sinPlan.codigo}: aún sin plan de acción`);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toEqual(['titular.area@coac.test']);
    expect(avisos[0]?.html).toContain('Han pasado 10 días');

    await alertas.ejecutarDiarias();
    expect(await mensajes(`Hallazgo ${sinPlan.codigo}: aún sin plan de acción`)).toHaveLength(1);
  });

  it('avisa cuando faltan 15 días o menos, y no lo repite al volver a ejecutar', async () => {
    reloj.avanzarDias(31);
    await alertas.ejecutarDiarias();
    const asunto = `Hallazgo ${conPlan.codigo}: vence en `;
    const avisos = await mensajes(asunto);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.asunto).toBe(`${asunto}11 días`);
    await alertas.ejecutarDiarias();
    expect(await mensajes(asunto)).toHaveLength(1);
  });

  it('avisa el vencimiento con copia al auditor y escala a los 30 días a Gerencia y Jefatura', async () => {
    reloj.avanzarDias(15);
    await alertas.ejecutarDiarias();
    const vencido = await mensajes(`Hallazgo ${conPlan.codigo}: vencido`);
    expect(vencido.filter((m) => m.asunto === `Hallazgo ${conPlan.codigo}: vencido`)).toHaveLength(
      1,
    );
    expect(await mensajes(`Hallazgo ${conPlan.codigo}: vencido hace más de`)).toHaveLength(0);

    reloj.avanzarDias(30);
    await alertas.ejecutarDiarias();
    const escalado = await mensajes(`Hallazgo ${conPlan.codigo}: vencido hace más de 30 días`);
    expect(escalado).toHaveLength(1);
    expect(escalado[0]?.destinatarios).toEqual(['titular.area@coac.test']);
    expect(escalado[0]?.conCopia).toHaveLength(2);
  });

  it('una regla deshabilitada no avisa', async () => {
    await prisma().reglaAlerta.update({
      where: { clave: 'vencido' },
      data: { habilitada: false },
    });
    // La fecha compromiso cambia (reprogramada), así que la clave de deduplicación es nueva.
    await prisma().hallazgo.update({
      where: { id: conPlan.id },
      data: { fechaCompromiso: new Date('2027-05-15T00:00:00Z') },
    });
    const antes = await mensajes(`Hallazgo ${conPlan.codigo}: vencido`);
    await alertas.ejecutarDiarias();
    expect(await mensajes(`Hallazgo ${conPlan.codigo}: vencido`)).toHaveLength(antes.length);
    await prisma().reglaAlerta.update({
      where: { clave: 'vencido' },
      data: { habilitada: true },
    });
  });
});

describe('resumen semanal (RF-70)', () => {
  it('envía a cada área la lista de sus hallazgos abiertos, una vez por día', async () => {
    const enviados = await alertas.ejecutarResumenSemanal();
    expect(enviados.resumen_semanal).toBeGreaterThanOrEqual(1);
    const resumen = (await mensajes('Resumen semanal de sus hallazgos')).filter((mensaje) =>
      mensaje.html.includes(conPlan.codigo),
    );
    expect(resumen).toHaveLength(1);
    expect(resumen[0]?.html).toMatch(/Hallazgos abiertos: [2-9]\./);
    expect(resumen[0]?.html).toContain(sinPlan.codigo);
    expect(resumen[0]?.html).toContain('vencido hace');

    await alertas.ejecutarResumenSemanal();
    expect(
      (await mensajes('Resumen semanal de sus hallazgos')).filter((mensaje) =>
        mensaje.html.includes(conPlan.codigo),
      ),
    ).toHaveLength(1);
  });
});
