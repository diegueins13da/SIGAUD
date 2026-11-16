import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ResumenPersonal } from '@sigaud/shared';
import {
  RelojPrueba,
  iniciarEntornoHttp,
  nuevaConexion,
  type Conexion,
  type EntornoHttp,
} from '../../soporte-pruebas/entorno-http.js';

const RUTA = '/api/v1/bandeja/resumen';
// «Hoy» es 2027-03-10.
const reloj = new RelojPrueba(new Date('2027-03-10T15:00:00Z'));
let entorno: EntornoHttp;
const conexiones: Record<string, Conexion> = {};

const prisma = () => entorno.baseDatos.prisma;

async function resumen(usuario: string): Promise<ResumenPersonal> {
  const respuesta = await entorno.peticion('GET', RUTA, conexiones[usuario] ?? nuevaConexion());
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuesta.cuerpo.datos as ResumenPersonal;
}

beforeAll(async () => {
  entorno = await iniciarEntornoHttp(reloj);
  for (const usuario of ['amolina', 'pvega', 'crios', 'gerencia', 'consejo', 'admin']) {
    conexiones[usuario] = await entorno.ingresar(usuario);
  }
}, 120_000);

afterAll(async () => {
  await entorno.cerrar();
});

describe('resumen personal de la bandeja (B2, B4 y B5)', () => {
  it('exige sesión', async () => {
    expect((await entorno.peticion('GET', RUTA, nuevaConexion())).estado).toBe(401);
  });

  it('el auditor ve sus propios hallazgos abiertos por estado, con los días del más antiguo', async () => {
    const datos = await resumen('amolina');
    expect(datos.area).toBeNull();
    const usuario = await prisma().usuario.findUniqueOrThrow({
      where: { nombreUsuario: 'amolina' },
    });
    const abiertos = await prisma().hallazgo.count({
      where: {
        levantadoPor: usuario.id,
        eliminadoEn: null,
        informe: { estado: 'emitido', eliminadoEn: null },
        estado: { notIn: ['completado', 'riesgo_asumido', 'desestimado'] },
      },
    });
    expect(datos.auditor?.total).toBe(abiertos);
    expect(datos.auditor?.porEstado.reduce((suma, fila) => suma + fila.cantidad, 0)).toBe(abiertos);
  });

  it('el área auditada ve solo los compromisos de sus cargos, con quién aprobaría reprogramar', async () => {
    const datos = await resumen('crios');
    expect(datos.auditor).toBeNull();
    const usuario = await prisma().usuario.findUniqueOrThrow({ where: { nombreUsuario: 'crios' } });
    const titular = await prisma().titularCargo.findFirstOrThrow({
      where: { usuarioId: usuario.id, hasta: null },
    });
    const propios = await prisma().hallazgo.count({
      where: {
        cargoId: titular.cargoId,
        eliminadoEn: null,
        estado: 'en_curso',
        informe: { estado: 'emitido', eliminadoEn: null },
      },
    });
    expect(datos.area?.compromisos).toHaveLength(propios);
    for (const compromiso of datos.area?.compromisos ?? []) {
      expect(['auditor', 'jefatura', 'gerencia']).toContain(compromiso.siguienteAprueba);
    }
    expect(datos.area?.cumplimiento.exigibles).toBeGreaterThanOrEqual(
      datos.area?.cumplimiento.cumplen ?? 0,
    );
  });

  it('la Gerencia, el órgano y el administrador no tienen resumen personal: nada de comparar personas', async () => {
    for (const usuario of ['gerencia', 'consejo', 'admin']) {
      const datos = await resumen(usuario);
      expect(datos.auditor).toBeNull();
      expect(datos.area).toBeNull();
    }
  });
});
