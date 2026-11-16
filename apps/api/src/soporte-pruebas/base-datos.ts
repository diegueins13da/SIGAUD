import { PrismaClient } from '@prisma/client';
import { PrismaServicio } from '../modulos/base-datos/prisma.servicio.js';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/**
 * Base de datos temporal por suite (09 §1): se crea una base nueva, se aplican las migraciones
 * reales con `prisma migrate deploy` y se elimina al terminar.
 *
 * Usa `SIGAUD_PRUEBAS_URL_ADMINISTRACION_BD`: una conexión con permiso para crear bases. Por
 * defecto apunta a la instancia de desarrollo local (`npm run bd:desarrollo:iniciar`).
 */
const URL_ADMINISTRACION_POR_DEFECTO = 'postgresql://sigaud@127.0.0.1:5433/postgres';

const rutaPrismaCli = fileURLToPath(
  new URL('../../../../node_modules/prisma/build/index.js', import.meta.url),
);
const rutaRaizApi = fileURLToPath(new URL('../..', import.meta.url));

export interface BaseDatosPrueba {
  readonly url: string;
  readonly prisma: PrismaServicio;
  /** Cierra la conexión y elimina la base temporal. */
  eliminar(): Promise<void>;
}

function conBaseDatos(urlAdministracion: string, baseDatos: string): string {
  const url = new URL(urlAdministracion);
  url.pathname = `/${baseDatos}`;
  // Cada suite abre dos grupos de conexiones (la base de la prueba y la aplicación) y se corren varias a la vez: sin un
  // tope, el valor por defecto de Prisma (varias por procesador) agota `max_connections` de PostgreSQL («too many
  // clients») y las pruebas fallan al azar con errores 500 que no tienen que ver con lo que se prueba.
  url.searchParams.set('connection_limit', '4');
  return url.toString();
}

export async function crearBaseDatosPrueba(): Promise<BaseDatosPrueba> {
  const urlAdministracion =
    process.env.SIGAUD_PRUEBAS_URL_ADMINISTRACION_BD ?? URL_ADMINISTRACION_POR_DEFECTO;
  const nombre = `sigaud_prueba_${randomBytes(6).toString('hex')}`;
  const administracion = new PrismaClient({ datasources: { db: { url: urlAdministracion } } });
  try {
    await administracion.$executeRawUnsafe(`CREATE DATABASE "${nombre}"`);
  } catch (error) {
    await administracion.$disconnect();
    throw new Error(
      `No se pudo conectar a PostgreSQL (${new URL(urlAdministracion).host}). ` +
        'Inicie la base de desarrollo con "npm run bd:desarrollo:iniciar" o defina ' +
        'SIGAUD_PRUEBAS_URL_ADMINISTRACION_BD.',
      { cause: error },
    );
  }

  const url = conBaseDatos(urlAdministracion, nombre);
  const migracion = spawnSync(process.execPath, [rutaPrismaCli, 'migrate', 'deploy'], {
    cwd: rutaRaizApi,
    env: { ...process.env, URL_BASE_DATOS: url },
    encoding: 'utf-8',
  });
  if (migracion.status !== 0) {
    await administracion.$executeRawUnsafe(`DROP DATABASE "${nombre}" WITH (FORCE)`);
    await administracion.$disconnect();
    throw new Error(`prisma migrate deploy falló:\n${migracion.stdout}\n${migracion.stderr}`);
  }

  const prisma = new PrismaServicio(url);
  return {
    url,
    prisma,
    async eliminar() {
      await prisma.$disconnect();
      await administracion.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nombre}" WITH (FORCE)`);
      await administracion.$disconnect();
    },
  };
}
