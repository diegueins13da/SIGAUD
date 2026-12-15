import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/planes';
const ANIO = 2036;
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;
let auditor: Conexion;
let gerencia: Conexion;
let correoJefatura: string;

const prisma = () => entorno.baseDatos.prisma;

/** Los correos que salieron con ese asunto. */
const enviados = (asunto: string) =>
  prisma().mensajeSalida.findMany({
    where: { asunto: { contains: asunto } },
    select: { asunto: true, destinatarios: true },
    orderBy: { creadoEn: 'asc' },
  });

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  auditor = await entorno.ingresar('rparedes');
  gerencia = await entorno.ingresar('gerencia');
  correoJefatura =
    (await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'pvega' } })).correo ?? '';
  expect(
    (await entorno.peticion('POST', BASE, jefatura, { anio: ANIO, origen: 'en_blanco' })).estado,
  ).toBe(201);
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('aviso «listo para revisión» del PAAR (F-01, paso 6)', () => {
  it('el Auditor avisa y la Jefatura recibe el correo, sin que lo reciba quien avisó', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/${String(ANIO)}/listo`, auditor);
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(204);

    const avisos = await enviados(`PAAR ${String(ANIO)} listo para revisión`);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.destinatarios).toEqual([correoJefatura]);
  });

  it('la Gerencia no puede avisar: no es quien prepara el plan', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/${String(ANIO)}/listo`, gerencia);
    expect(respuesta.estado).toBe(403);
  });

  it('un año sin plan responde «no encontrado» y no avisa a nadie', async () => {
    const respuesta = await entorno.peticion('POST', `${BASE}/2099/listo`, jefatura);
    expect(respuesta.estado).toBe(404);
    expect(await enviados('PAAR 2099')).toHaveLength(0);
  });
});
