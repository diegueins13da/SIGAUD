import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '../../comun/actor.js';
import { MARCA_SECRETO_OCULTO } from '../../comun/ocultar-secretos.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../../soporte-pruebas/base-datos.js';
import { BitacoraServicio } from './bitacora.servicio.js';

let baseDatos: BaseDatosPrueba;
let bitacora: BitacoraServicio;

const jefatura: Actor = {
  usuarioId: '00000000-0000-4000-8000-000000000001',
  nombreCompleto: 'Paola Vega',
  claveRol: 'jefatura_auditoria',
  rolBase: 'jefatura_auditoria',
  ip: '10.0.0.15',
};

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  bitacora = new BitacoraServicio(baseDatos.prisma);
}, 60_000);

afterAll(async () => {
  await baseDatos.eliminar();
});

describe('BitacoraServicio', () => {
  it('registra quién hizo qué, con el estado anterior y el posterior', async () => {
    await bitacora.registrar({
      accion: 'plan.aprobado',
      entidad: 'planes_auditoria',
      entidadId: '2027',
      antes: { estado: 'borrador' },
      despues: { estado: 'aprobado', numeroActa: 'CV-052-2026' },
      actor: jefatura,
    });
    const fila = await baseDatos.prisma.bitacora.findFirstOrThrow({
      where: { accion: 'plan.aprobado' },
    });
    expect(fila).toMatchObject({
      actorId: jefatura.usuarioId,
      nombreActor: 'Paola Vega',
      rolActor: 'jefatura_auditoria',
      ip: '10.0.0.15',
      entidad: 'planes_auditoria',
      entidadId: '2027',
      antes: { estado: 'borrador' },
      despues: { estado: 'aprobado', numeroActa: 'CV-052-2026' },
    });
  });

  it('acepta acciones del sistema sin actor', async () => {
    await bitacora.registrar({ accion: 'respaldo.completado' });
    const fila = await baseDatos.prisma.bitacora.findFirstOrThrow({
      where: { accion: 'respaldo.completado' },
    });
    expect(fila.actorId).toBeNull();
    expect(fila.nombreActor).toBeNull();
  });

  it('nunca guarda contraseñas ni secretos de la configuración', async () => {
    await bitacora.registrar({
      accion: 'configuracion.actualizada',
      entidad: 'configuracion_sistema',
      antes: { servidor: 'smtp.coac.test', contrasena: 'vieja' },
      despues: { servidor: 'smtp.coac.test', contrasena: 'nueva', tokenApi: 'abc' },
      actor: jefatura,
    });
    const fila = await baseDatos.prisma.bitacora.findFirstOrThrow({
      where: { accion: 'configuracion.actualizada' },
    });
    expect(fila.antes).toEqual({ servidor: 'smtp.coac.test', contrasena: MARCA_SECRETO_OCULTO });
    expect(fila.despues).toEqual({
      servidor: 'smtp.coac.test',
      contrasena: MARCA_SECRETO_OCULTO,
      tokenApi: MARCA_SECRETO_OCULTO,
    });
  });

  it('se confirma o se deshace junto con la transacción del caso de uso', async () => {
    await expect(
      baseDatos.prisma.$transaction(async (transaccion) => {
        await bitacora.registrar({ accion: 'prueba.revertida' }, transaccion);
        throw new Error('falla después de registrar');
      }),
    ).rejects.toThrow('falla después de registrar');
    expect(await baseDatos.prisma.bitacora.count({ where: { accion: 'prueba.revertida' } })).toBe(
      0,
    );

    await baseDatos.prisma.$transaction(async (transaccion) => {
      await bitacora.registrar({ accion: 'prueba.confirmada' }, transaccion);
    });
    expect(await baseDatos.prisma.bitacora.count({ where: { accion: 'prueba.confirmada' } })).toBe(
      1,
    );
  });

  it('verifica la cadena de hashes completa', async () => {
    const resultado = await bitacora.verificarCadena();
    expect(resultado.valida).toBe(true);
    expect(resultado.revisadas).toBeGreaterThanOrEqual(4);
    expect(resultado.idRoto).toBeNull();
  });
});
