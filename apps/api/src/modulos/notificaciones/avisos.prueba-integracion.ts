import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const HALLAZGOS = '/api/v1/hallazgos';
const INFORMES = '/api/v1/informes';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
let auditor: Conexion;
let jefatura: Conexion;
let area: Conexion;
let cargoDelArea: string;

const prisma = () => entorno.baseDatos.prisma;

interface Mensaje {
  asunto: string;
  destinatarios: string[];
  conCopia: string[];
  html: string;
}

const mensajes = async (filtro: string): Promise<Mensaje[]> =>
  prisma().mensajeSalida.findMany({
    where: { asunto: { contains: filtro } },
    orderBy: { creadoEn: 'asc' },
    select: { asunto: true, destinatarios: true, conCopia: true, html: true },
  });

async function informeConHallazgo(): Promise<{
  informeId: string;
  codigoInforme: string;
  hallazgoId: string;
}> {
  const informe = await entorno.peticion('POST', INFORMES, auditor, {
    asunto: 'Informe para probar los avisos',
    origen: 'INT',
  });
  const datosInforme = informe.cuerpo.datos as { id: string; codigo: string };
  const hallazgo = await entorno.peticion('POST', HALLAZGOS, auditor, {
    informeId: datosInforme.id,
    titulo: 'Conciliaciones sin firma',
    condicion: 'Las conciliaciones no se firman',
    criterio: 'El manual exige la firma',
    causaRaiz: 'No hay un revisor',
    recomendacion: 'Asignar un revisor',
    riesgo: 'medio',
    cargoId: cargoDelArea,
    entregable: 'Conciliaciones firmadas',
  });
  return {
    informeId: datosInforme.id,
    codigoInforme: datosInforme.codigo,
    hallazgoId: (hallazgo.cuerpo.datos as { id: string }).id,
  };
}

async function emitir(informeId: string): Promise<void> {
  await entorno.peticion('PUT', `${INFORMES}/${informeId}/reunion-cierre`, auditor, {
    realizadaEl: '2027-03-09',
    numeroActa: 'ACTA-1',
    asistentes: '',
    respuestaEscrita: true,
  });
  const envio = await entorno.peticion(
    'POST',
    `${INFORMES}/${informeId}/enviar-revision`,
    auditor,
    {},
  );
  expect(envio.estado, JSON.stringify(envio.cuerpo)).toBe(204);
  const emision = await entorno.peticion('POST', `${INFORMES}/${informeId}/emitir`, jefatura, {});
  expect(emision.estado, JSON.stringify(emision.cuerpo)).toBe(204);
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  auditor = await entorno.ingresar('amolina');
  jefatura = await entorno.ingresar('pvega');
  area = await entorno.ingresar('crios');
  const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
  const titular = await prisma().titularCargo.findFirstOrThrow({
    where: { usuarioId: usuario.id, hasta: null },
  });
  cargoDelArea = titular.cargoId;
  await prisma().titularCargo.update({
    where: { id: titular.id },
    data: { correoTitular: 'Titular.Area@coac.test' },
  });
  await prisma().suplencia.create({
    data: {
      cargoId: cargoDelArea,
      nombre: 'Persona que suple',
      correo: 'suplente@coac.test',
      desde: new Date('2027-03-01T00:00:00Z'),
      hasta: new Date('2027-03-31T00:00:00Z'),
    },
  });
  // Una suplencia ya terminada no recibe nada.
  await prisma().suplencia.create({
    data: {
      cargoId: cargoDelArea,
      nombre: 'Suplente anterior',
      correo: 'anterior@coac.test',
      desde: new Date('2027-01-01T00:00:00Z'),
      hasta: new Date('2027-02-01T00:00:00Z'),
    },
  });
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('emisión del informe (RF-70)', () => {
  it('avisa al suplente vigente con copia al titular y al auditor, y pide el acuse de Gerencia y del órgano', async () => {
    const { informeId, codigoInforme } = await informeConHallazgo();
    await emitir(informeId);

    const aviso = (await mensajes(`Informe ${codigoInforme}: presente su plan de acción`))[0];
    expect(aviso).toBeDefined();
    // CA-10.1: durante la suplencia el aviso va a quien suple y el titular queda en copia; la suplencia ya terminada no recibe nada.
    expect(aviso?.destinatarios).toEqual(['suplente@coac.test']);
    expect(aviso?.conCopia).toHaveLength(2);
    expect(aviso?.conCopia).toContain('Titular.Area@coac.test');
    expect(aviso?.conCopia).not.toContain('anterior@coac.test');
    expect(aviso?.html).toContain('lang="es"');
    expect(aviso?.html).toContain(`/informes/${informeId}`);

    const acuse = (await mensajes(`Informe ${codigoInforme}: confirme su recepción`))[0];
    expect(acuse?.destinatarios.length).toBeGreaterThanOrEqual(2);
  });

  it('una regla deshabilitada no envía nada', async () => {
    await prisma().reglaAlerta.update({
      where: { clave: 'informe_emitido' },
      data: { habilitada: false },
    });
    try {
      const { informeId, codigoInforme } = await informeConHallazgo();
      await emitir(informeId);
      expect(await mensajes(`Informe ${codigoInforme}: presente su plan de acción`)).toHaveLength(
        0,
      );
    } finally {
      await prisma().reglaAlerta.update({
        where: { clave: 'informe_emitido' },
        data: { habilitada: true },
      });
    }
  });

  it('usa el asunto y el cuerpo que la cooperativa dejó en la regla, con el HTML escapado', async () => {
    await prisma().reglaAlerta.update({
      where: { clave: 'informe_emitido' },
      data: {
        asuntoPlantilla: 'Nuevo informe {codigo}',
        cuerpoPlantilla: 'Revise <b>{codigo}</b> & responda en {dias} días',
      },
    });
    const { informeId, codigoInforme } = await informeConHallazgo();
    await emitir(informeId);
    const aviso = (await mensajes(`Nuevo informe ${codigoInforme}`))[0];
    expect(aviso).toBeDefined();
    expect(aviso?.html).toContain(
      `Revise &lt;b&gt;${codigoInforme}&lt;/b&gt; &amp; responda en {dias} días`,
    );
    expect(aviso?.html).not.toContain('<b>');
  });
});

describe('solicitudes por aprobar (RF-70)', () => {
  it('el informe enviado a revisión avisa a la Jefatura y la respuesta del área, al auditor dueño', async () => {
    const { informeId, codigoInforme, hallazgoId } = await informeConHallazgo();
    await emitir(informeId);
    const aviso = (await mensajes('Tiene una solicitud por aprobar')).filter((mensaje) =>
      mensaje.html.includes(`El informe ${codigoInforme} espera su revisión`),
    );
    expect(aviso).toHaveLength(1);
    const jefaturaUsuario = await prisma().usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'pvega' },
    });
    expect(aviso[0]?.destinatarios).toContain(jefaturaUsuario.correo);

    const antes = (await mensajes('Tiene una solicitud por aprobar')).length;
    const respuesta = await entorno.peticion('POST', `${HALLAZGOS}/${hallazgoId}/respuesta`, area, {
      postura: 'acepta',
      accion: 'Asignar un revisor',
      ejecutor: 'Contador General',
      fechaPropuesta: '2027-05-01',
    });
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
    const despues = await mensajes('Tiene una solicitud por aprobar');
    expect(despues).toHaveLength(antes + 1);
    const auditorUsuario = await prisma().usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'amolina' },
    });
    expect(despues.at(-1)?.destinatarios).toEqual([auditorUsuario.correo]);
    expect(despues.at(-1)?.html).toContain('presentó su plan de acción');
  });
});
