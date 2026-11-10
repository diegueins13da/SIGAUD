import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolverConfiguracion } from '../../configuracion/configuracion.js';
import { SaludServicio } from '../../salud/salud.servicio.js';
import { crearBaseDatosPrueba, type BaseDatosPrueba } from '../../soporte-pruebas/base-datos.js';
import { TrabajosServicio } from './trabajos.servicio.js';

let baseDatos: BaseDatosPrueba;
let trabajos: TrabajosServicio;
let salud: SaludServicio;
const ejecuciones: unknown[] = [];

/** Espera hasta que se cumpla la condición o se agote el tiempo. */
async function esperarHasta(condicion: () => boolean, milisegundos = 15_000): Promise<void> {
  const limite = Date.now() + milisegundos;
  while (!condicion()) {
    if (Date.now() > limite) throw new Error('Se agotó el tiempo esperando la condición');
    await new Promise((resolver) => setTimeout(resolver, 100));
  }
}

beforeAll(async () => {
  baseDatos = await crearBaseDatosPrueba();
  const configuracion = resolverConfiguracion(
    { SIGAUD_URL_BASE_DATOS: baseDatos.url },
    undefined,
    '/tmp',
  );
  salud = new SaludServicio(configuracion);
  trabajos = new TrabajosServicio(configuracion, salud);
  trabajos.registrar({
    nombre: 'prueba.registrar',
    manejador: (datos) => {
      ejecuciones.push(datos);
      return Promise.resolve();
    },
  });
  await trabajos.onApplicationBootstrap();
}, 60_000);

afterAll(async () => {
  await trabajos.onApplicationShutdown();
  await baseDatos.eliminar();
});

describe('TrabajosServicio (pg-boss)', () => {
  it('crea su esquema en la misma base de datos, sin Redis', async () => {
    const esquemas = await baseDatos.prisma.$queryRaw<{ schema_name: string }[]>`
      SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'pgboss'`;
    expect(esquemas).toHaveLength(1);
  });

  it('ejecuta un trabajo encolado con sus datos', async () => {
    await trabajos.encolar('prueba.registrar', { hallazgo: 'INF2026-12' });
    await esperarHasta(() => ejecuciones.length >= 1);
    expect(ejecuciones[0]).toEqual({ hallazgo: 'INF2026-12' });
  });

  it('informa su estado en /salud', async () => {
    const respuesta = await salud.consultar();
    expect(respuesta.comprobaciones.trabajos).toEqual({ estado: 'activo' });
  });

  it('rechaza registrar dos veces el mismo trabajo', () => {
    expect(() => {
      trabajos.registrar({ nombre: 'prueba.registrar', manejador: () => Promise.resolve() });
    }).toThrow(/ya está registrado/);
  });
});
