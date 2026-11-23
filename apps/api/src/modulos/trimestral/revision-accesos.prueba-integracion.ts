import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ItemBandeja,
  RespuestaRevisionAcceso,
  RespuestaRevisionPendiente,
} from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const BASE = '/api/v1/revisiones-acceso';
const reloj = new RelojPrueba(new Date('2026-11-10T15:00:00Z'));
let entorno: EntornoHttp;
let jefatura: Conexion;
let admin: Conexion;
let auditor: Conexion;

const pendiente = async (): Promise<RespuestaRevisionPendiente> =>
  (await entorno.peticion('GET', `${BASE}/pendiente`, jefatura)).cuerpo
    .datos as RespuestaRevisionPendiente;

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  jefatura = await entorno.ingresar('pvega');
  admin = await entorno.ingresar('admin');
  auditor = await entorno.ingresar('amolina');
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('revisión trimestral de accesos (RF-101, F-12, SoD-6)', () => {
  it('la certifica la Jefatura: ni el Administrador, ni un auditor, ni quien no ingresó', async () => {
    expect((await entorno.peticion('GET', `${BASE}/pendiente`, nuevaConexion())).estado).toBe(401);
    expect((await entorno.peticion('GET', `${BASE}/pendiente`, admin)).estado).toBe(403);
    expect((await entorno.peticion('GET', `${BASE}/pendiente`, auditor)).estado).toBe(403);
    expect((await entorno.peticion('POST', BASE, admin, { detalles: [] })).estado).toBe(403);
  });

  it('lista las cuentas activas del trimestre con su rol y si hace mucho que no ingresan', async () => {
    const datos = await pendiente();
    expect(datos).toMatchObject({ periodo: '2026-Q4', certificada: false });
    expect(datos.usuarios.length).toBeGreaterThan(5);
    expect(datos.usuarios.find((u) => u.nombreUsuario === 'pvega')?.nombreRol).toBeTruthy();
  });

  it('mientras no se certifica, la Jefatura lo ve entre sus pendientes', async () => {
    const lista = (await entorno.peticion('GET', '/api/v1/bandeja', jefatura)).cuerpo
      .datos as ItemBandeja[];
    expect(lista.find((item) => item.tipo === 'revision_accesos_pendiente')).toMatchObject({
      referencia: '2026-Q4',
      enlace: '/revision-accesos',
    });
  });

  it('exige decidir sobre todas las cuentas, una sola vez cada una', async () => {
    const datos = await pendiente();
    const faltando = datos.usuarios
      .slice(1)
      .map((u) => ({ usuarioId: u.id, decision: 'mantener' }));
    const incompleta = await entorno.peticion('POST', BASE, jefatura, { detalles: faltando });
    expect(incompleta.estado).toBe(422);
    expect(incompleta.cuerpo.error.codigo).toBe('REVISION_INCOMPLETA');
    const repetida = await entorno.peticion('POST', BASE, jefatura, {
      detalles: [...datos.usuarios, datos.usuarios[0]].map((u) => ({
        usuarioId: u?.id,
        decision: 'mantener',
      })),
    });
    expect(repetida.cuerpo.error.codigo).toBe('REVISION_INCOMPLETA');
  });

  it('nadie revoca su propio acceso ni deja al sistema sin Administrador', async () => {
    const datos = await pendiente();
    const propio = datos.usuarios.map((u) => ({
      usuarioId: u.id,
      decision: u.nombreUsuario === 'pvega' ? 'revocar' : 'mantener',
    }));
    expect(
      (await entorno.peticion('POST', BASE, jefatura, { detalles: propio })).cuerpo.error.codigo,
    ).toBe('ACCION_SOBRE_SI_MISMO');
    const sinAdmin = datos.usuarios.map((u) => ({
      usuarioId: u.id,
      decision: u.nombreUsuario === 'admin' ? 'revocar' : 'mantener',
    }));
    expect(
      (await entorno.peticion('POST', BASE, jefatura, { detalles: sinAdmin })).cuerpo.error.codigo,
    ).toBe('ULTIMO_ADMINISTRADOR');
  });

  it('al certificar, los revocados se desactivan y sus sesiones se cierran; queda el registro', async () => {
    const datos = await pendiente();
    const colega = await entorno.ingresar('enavarrete');
    const detalles = datos.usuarios.map((u) => ({
      usuarioId: u.id,
      decision: u.nombreUsuario === 'enavarrete' ? 'revocar' : 'mantener',
    }));
    const hecho = await entorno.peticion('POST', BASE, jefatura, { detalles });
    expect(hecho.estado).toBe(201);
    const revocado = await entorno.baseDatos.prisma.usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'enavarrete' },
    });
    expect(revocado.activo).toBe(false);
    expect((await entorno.peticion('GET', '/api/v1/autenticacion/sesion', colega)).estado).toBe(
      401,
    );

    const historial = (await entorno.peticion('GET', BASE, jefatura)).cuerpo
      .datos as RespuestaRevisionAcceso[];
    expect(historial[0]).toMatchObject({
      periodo: '2026-Q4',
      mantenidos: datos.usuarios.length - 1,
      revocados: 1,
    });
    expect(historial[0]?.revocadas.map((r) => r.nombreUsuario)).toEqual(['enavarrete']);
    expect((await pendiente()).certificada).toBe(true);
    const huellas = await entorno.baseDatos.prisma.bitacora.count({
      where: { accion: { in: ['revision_acceso.certificada', 'usuario.acceso_revocado'] } },
    });
    expect(huellas).toBe(2);
  });

  it('una vez certificada deja de ser un pendiente', async () => {
    const lista = (await entorno.peticion('GET', '/api/v1/bandeja', jefatura)).cuerpo
      .datos as ItemBandeja[];
    expect(lista.some((item) => item.tipo === 'revision_accesos_pendiente')).toBe(false);
  });

  it('el mismo trimestre no se certifica dos veces', async () => {
    const datos = await pendiente();
    const otra = await entorno.peticion('POST', BASE, jefatura, {
      detalles: datos.usuarios.map((u) => ({ usuarioId: u.id, decision: 'mantener' })),
    });
    expect(otra.estado).toBe(422);
    expect(otra.cuerpo.error.codigo).toBe('REVISION_YA_CERTIFICADA');
  });
});
