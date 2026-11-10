import { PrismaClient } from '@prisma/client';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/**
 * Base de datos temporal por suite (09 §1): se crea una base nueva, se aplican las migraciones
 * reales con `prisma migrate deploy` y se elimina al terminar.
 *
 * Usa `SIGAUD_TEST_DATABASE_ADMIN_URL` (una conexión con permiso para crear bases). Por defecto
 * apunta a la instancia de desarrollo local (`npm run db:dev:start`).
 */
const DEFAULT_ADMIN_URL = 'postgresql://sigaud@127.0.0.1:5433/postgres';

const prismaCli = fileURLToPath(
  new URL('../../../../node_modules/prisma/build/index.js', import.meta.url),
);
const apiRoot = fileURLToPath(new URL('../..', import.meta.url));

export interface TestDatabase {
  readonly url: string;
  readonly prisma: PrismaClient;
  drop(): Promise<void>;
}

function withDatabase(adminUrl: string, database: string): string {
  const url = new URL(adminUrl);
  url.pathname = `/${database}`;
  return url.toString();
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const adminUrl = process.env.SIGAUD_TEST_DATABASE_ADMIN_URL ?? DEFAULT_ADMIN_URL;
  const name = `sigaud_test_${randomBytes(6).toString('hex')}`;
  const admin = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } catch (error) {
    await admin.$disconnect();
    throw new Error(
      `No se pudo conectar a PostgreSQL (${new URL(adminUrl).host}). ` +
        'Inicie la base de desarrollo con "npm run db:dev:start" o defina SIGAUD_TEST_DATABASE_ADMIN_URL.',
      { cause: error },
    );
  }

  const url = withDatabase(adminUrl, name);
  const migrate = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf-8',
  });
  if (migrate.status !== 0) {
    await admin.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
    await admin.$disconnect();
    throw new Error(`prisma migrate deploy falló:\n${migrate.stdout}\n${migrate.stderr}`);
  }

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  return {
    url,
    prisma,
    async drop() {
      await prisma.$disconnect();
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.$disconnect();
    },
  };
}
