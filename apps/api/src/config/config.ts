import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const portSchema = z.number().int().min(1).max(65535);

const fileSchema = z.object({
  port: portSchema.optional(),
  host: z.string().min(1).optional(),
  logLevel: z.enum(LOG_LEVELS).optional(),
  timezone: z.string().min(1).optional(),
  database: z.object({ url: z.string().min(1) }).optional(),
});

export interface AppConfig {
  /** `install` mientras no exista base de datos configurada (asistente /install, T-201). */
  mode: 'install' | 'normal';
  port: number;
  host: string;
  dataDir: string;
  logLevel: (typeof LOG_LEVELS)[number];
  timezone: string;
  databaseUrl: string | undefined;
}

export const CONFIG_FILE_NAME = 'sigaud.config.json';

type Env = Readonly<Record<string, string | undefined>>;

function envNumber(value: string | undefined, name: string): number | undefined {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new Error(`${name} must be an integer`);
  return parsed;
}

/**
 * Función pura: combina el contenido de `sigaud.config.json` con las variables
 * `SIGAUD_*` (que tienen prioridad). No lee disco ni entorno.
 */
export function resolveConfig(env: Env, fileContent: unknown, dataDir: string): AppConfig {
  const file = fileSchema.parse(fileContent ?? {});
  const logLevel = z.enum(LOG_LEVELS).parse(env.SIGAUD_LOG_LEVEL ?? file.logLevel ?? 'info');
  const port = portSchema.parse(envNumber(env.SIGAUD_PORT, 'SIGAUD_PORT') ?? file.port ?? 3000);
  const envDatabaseUrl = env.SIGAUD_DATABASE_URL;
  const databaseUrl =
    envDatabaseUrl !== undefined && envDatabaseUrl !== '' ? envDatabaseUrl : file.database?.url;

  return {
    mode: databaseUrl ? 'normal' : 'install',
    port,
    host: env.SIGAUD_HOST ?? file.host ?? '127.0.0.1',
    dataDir,
    logLevel,
    timezone: env.SIGAUD_TIMEZONE ?? file.timezone ?? 'America/Guayaquil',
    databaseUrl,
  };
}

/** Lee `sigaud.config.json` de la carpeta de datos y aplica las variables de entorno. */
export function loadConfig(env: Env = process.env): AppConfig {
  const dataDir = path.resolve(env.SIGAUD_DATA_DIR ?? path.join(process.cwd(), 'data'));
  const file = path.join(dataDir, CONFIG_FILE_NAME);
  // La ruta sale de la configuración del servicio (SIGAUD_DATA_DIR), no de datos de usuario.
  /* eslint-disable security/detect-non-literal-fs-filename */
  const content: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf-8')) : undefined;
  /* eslint-enable security/detect-non-literal-fs-filename */
  return resolveConfig(env, content, dataDir);
}
