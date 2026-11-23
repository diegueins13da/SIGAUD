import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

type VariablesEntorno = Readonly<Record<string, string | undefined>>;

const VERSIONES_RECIENTES = [19, 18, 17, 16, 15, 14];

/** Carpetas donde los paquetes de PostgreSQL dejan sus herramientas de línea de comandos. */
function carpetasCandidatas(entorno: VariablesEntorno, plataforma: NodeJS.Platform): string[] {
  const carpetas: string[] = [];
  if (entorno.SIGAUD_PG_BIN) carpetas.push(entorno.SIGAUD_PG_BIN);
  carpetas.push(...(entorno.PATH ?? '').split(path.delimiter).filter((c) => c !== ''));
  for (const version of VERSIONES_RECIENTES) {
    if (plataforma === 'win32') {
      carpetas.push(`C:\\Program Files\\PostgreSQL\\${version}\\bin`);
    } else {
      carpetas.push(`/usr/lib/postgresql/${version}/bin`, `/usr/pgsql-${version}/bin`);
    }
  }
  return carpetas;
}

/**
 * Ruta completa de una herramienta de PostgreSQL (`pg_dump`, `pg_restore`), o `undefined` si no está. Se busca primero
 * en `SIGAUD_PG_BIN` (lo que indique quien instala), luego en el `PATH` y en los lugares habituales.
 */
export function localizarHerramientaPostgres(
  nombre: 'pg_dump' | 'pg_restore',
  entorno: VariablesEntorno = process.env,
  plataforma: NodeJS.Platform = process.platform,
): string | undefined {
  const archivo = plataforma === 'win32' ? `${nombre}.exe` : nombre;
  for (const carpeta of carpetasCandidatas(entorno, plataforma)) {
    const ruta = path.join(carpeta, archivo);
    // La carpeta sale de la configuración del servicio y de rutas fijas, nunca de datos de la persona.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    if (existsSync(ruta)) return ruta;
  }
  return undefined;
}

export interface ResultadoProceso {
  readonly codigoSalida: number;
  readonly salida: string;
  readonly errores: string;
}

/**
 * Ejecuta una herramienta sin pasar por un intérprete de comandos (los argumentos no se interpretan) y devuelve su
 * resultado en lugar de lanzar un error cuando termina con un código distinto de cero.
 */
export function ejecutarProceso(
  ruta: string,
  argumentos: readonly string[],
  opciones: { entorno?: VariablesEntorno; tiempoMaximoMs?: number } = {},
): Promise<ResultadoProceso> {
  return new Promise((resolver, rechazar) => {
    execFile(
      ruta,
      [...argumentos],
      {
        env: { ...process.env, ...opciones.entorno },
        timeout: opciones.tiempoMaximoMs ?? 2 * 60 * 60 * 1000,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      },
      (error, salida, errores) => {
        if (error && typeof error.code !== 'number') {
          rechazar(new Error(error.message, { cause: error }));
          return;
        }
        resolver({
          codigoSalida: typeof error?.code === 'number' ? error.code : 0,
          salida,
          errores,
        });
      },
    );
  });
}
