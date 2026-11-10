import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Client } from 'pg';

/**
 * Aplica las migraciones sin necesitar la herramienta de línea de comandos de Prisma, que no viaja en
 * el paquete de la cooperativa (ADR-003). Lee las carpetas `migraciones/<fecha>_<nombre>/migration.sql`
 * y deja el mismo registro que Prisma en la tabla `_prisma_migrations`, de modo que `prisma migrate
 * status` y las actualizaciones posteriores las reconocen como aplicadas.
 */

const TABLA_MIGRACIONES = '_prisma_migrations';

/** Dónde buscar las migraciones: el paquete instalado primero y, en desarrollo, el código fuente. */
function candidatosDirectorioMigraciones(): string[] {
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  return [
    process.env.SIGAUD_DIRECTORIO_MIGRACIONES ?? '',
    path.resolve(aqui, '../../prisma/migraciones'),
    path.resolve(aqui, '../../../src/prisma/migraciones'),
  ].filter((ruta) => ruta !== '');
}

/** Devuelve la carpeta de migraciones, o `undefined` si no se encuentra. */
export function localizarDirectorioMigraciones(
  candidatos = candidatosDirectorioMigraciones(),
): string | undefined {
  // Las rutas salen de la configuración del servicio y del propio paquete, no de datos del usuario.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  return candidatos.find((ruta) => existsSync(ruta));
}

export interface MigracionEnDisco {
  readonly nombre: string;
  readonly sql: string;
  /** SHA-256 del archivo, igual al que calcula Prisma. */
  readonly checksum: string;
}

export function leerMigraciones(directorio: string): MigracionEnDisco[] {
  /* eslint-disable security/detect-non-literal-fs-filename */
  return readdirSync(directorio, { withFileTypes: true })
    .filter((entrada) => entrada.isDirectory())
    .map((entrada) => entrada.name)
    .sort()
    .map((nombre) => {
      const sql = readFileSync(path.join(directorio, nombre, 'migration.sql'), 'utf-8');
      return { nombre, sql, checksum: createHash('sha256').update(sql).digest('hex') };
    });
  /* eslint-enable security/detect-non-literal-fs-filename */
}

export interface ResultadoMigraciones {
  readonly aplicadas: string[];
  readonly yaAplicadas: string[];
}

/**
 * Aplica las migraciones pendientes, cada una en su propia transacción. Es idempotente: las que ya
 * están registradas se saltan. Si una migración ya aplicada fue modificada en disco, falla, porque
 * la base de datos y el código dejarían de coincidir (AGENTS §4: no se modifica una migración publicada).
 */
export async function aplicarMigraciones(
  cliente: Client,
  directorio: string,
  alProgresar?: (mensaje: string, hechas: number, total: number) => void,
): Promise<ResultadoMigraciones> {
  await cliente.query(`
    CREATE TABLE IF NOT EXISTS "${TABLA_MIGRACIONES}" (
      "id" VARCHAR(36) PRIMARY KEY NOT NULL,
      "checksum" VARCHAR(64) NOT NULL,
      "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL,
      "logs" TEXT,
      "rolled_back_at" TIMESTAMPTZ,
      "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    )`);

  const registradas = await cliente.query<{
    migration_name: string;
    checksum: string;
    finished_at: Date | null;
    rolled_back_at: Date | null;
  }>(`SELECT migration_name, checksum, finished_at, rolled_back_at FROM "${TABLA_MIGRACIONES}"`);
  const porNombre = new Map(registradas.rows.map((fila) => [fila.migration_name, fila]));

  const enDisco = leerMigraciones(directorio);
  const resultado: ResultadoMigraciones = { aplicadas: [], yaAplicadas: [] };

  for (const [indice, migracion] of enDisco.entries()) {
    const previa = porNombre.get(migracion.nombre);
    if (previa) {
      if (previa.checksum !== migracion.checksum) {
        throw new Error(
          `La migración ${migracion.nombre} ya estaba aplicada y su contenido cambió. No se modifica una migración publicada.`,
        );
      }
      if (previa.finished_at === null || previa.rolled_back_at !== null) {
        throw new Error(
          `La migración ${migracion.nombre} quedó incompleta en un intento anterior.`,
        );
      }
      resultado.yaAplicadas.push(migracion.nombre);
      continue;
    }

    alProgresar?.(`Aplicando ${migracion.nombre}`, indice, enDisco.length);
    const inicio = new Date();
    try {
      await cliente.query('BEGIN');
      await cliente.query(migracion.sql);
      await cliente.query(
        `INSERT INTO "${TABLA_MIGRACIONES}" (id, checksum, migration_name, started_at, finished_at, applied_steps_count)
         VALUES ($1, $2, $3, $4, now(), 1)`,
        [randomUUID(), migracion.checksum, migracion.nombre, inicio],
      );
      await cliente.query('COMMIT');
    } catch (error) {
      await cliente.query('ROLLBACK');
      throw new Error(
        `Falló la migración ${migracion.nombre}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    resultado.aplicadas.push(migracion.nombre);
  }
  alProgresar?.('Migraciones al día', enDisco.length, enDisco.length);
  return resultado;
}
