import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const NIVELES_REGISTRO = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const esquemaPuerto = z.number().int().min(1).max(65535);

/** Estructura permitida de `sigaud.configuracion.json` (03 §9). */
const esquemaArchivoConfiguracion = z.object({
  puerto: esquemaPuerto.optional(),
  anfitrion: z.string().min(1).optional(),
  nivelRegistro: z.enum(NIVELES_REGISTRO).optional(),
  zonaHoraria: z.string().min(1).optional(),
  baseDatos: z.object({ url: z.string().min(1) }).optional(),
});

export interface ConfiguracionAplicacion {
  /** `instalacion` mientras no haya base de datos configurada (asistente /instalacion, T-201). */
  modo: 'instalacion' | 'normal';
  puerto: number;
  anfitrion: string;
  directorioDatos: string;
  nivelRegistro: (typeof NIVELES_REGISTRO)[number];
  zonaHoraria: string;
  urlBaseDatos: string | undefined;
}

export const NOMBRE_ARCHIVO_CONFIGURACION = 'sigaud.configuracion.json';

type VariablesEntorno = Readonly<Record<string, string | undefined>>;

function numeroDeEntorno(valor: string | undefined, nombre: string): number | undefined {
  if (valor === undefined || valor === '') return undefined;
  const numero = Number(valor);
  if (!Number.isInteger(numero)) throw new Error(`${nombre} debe ser un número entero`);
  return numero;
}

/**
 * Función pura: combina el contenido de `sigaud.configuracion.json` con las variables `SIGAUD_*`,
 * que tienen prioridad. No lee el disco ni el entorno, por lo que es fácil de probar.
 */
export function resolverConfiguracion(
  entorno: VariablesEntorno,
  contenidoArchivo: unknown,
  directorioDatos: string,
): ConfiguracionAplicacion {
  const archivo = esquemaArchivoConfiguracion.parse(contenidoArchivo ?? {});
  const nivelRegistro = z
    .enum(NIVELES_REGISTRO)
    .parse(entorno.SIGAUD_NIVEL_REGISTRO ?? archivo.nivelRegistro ?? 'info');
  const puerto = esquemaPuerto.parse(
    numeroDeEntorno(entorno.SIGAUD_PUERTO, 'SIGAUD_PUERTO') ?? archivo.puerto ?? 3000,
  );
  const urlDeEntorno = entorno.SIGAUD_URL_BASE_DATOS;
  const urlBaseDatos =
    urlDeEntorno !== undefined && urlDeEntorno !== '' ? urlDeEntorno : archivo.baseDatos?.url;

  return {
    modo: urlBaseDatos ? 'normal' : 'instalacion',
    puerto,
    anfitrion: entorno.SIGAUD_ANFITRION ?? archivo.anfitrion ?? '127.0.0.1',
    directorioDatos,
    nivelRegistro,
    zonaHoraria: entorno.SIGAUD_ZONA_HORARIA ?? archivo.zonaHoraria ?? 'America/Guayaquil',
    urlBaseDatos,
  };
}

/** Lee `sigaud.configuracion.json` de la carpeta de datos y le aplica las variables de entorno. */
export function cargarConfiguracion(
  entorno: VariablesEntorno = process.env,
): ConfiguracionAplicacion {
  const directorioDatos = path.resolve(
    entorno.SIGAUD_DIRECTORIO_DATOS ?? path.join(process.cwd(), 'datos'),
  );
  const rutaArchivo = path.join(directorioDatos, NOMBRE_ARCHIVO_CONFIGURACION);
  // La ruta sale de la configuración del servicio (SIGAUD_DIRECTORIO_DATOS), no de datos del usuario.
  /* eslint-disable security/detect-non-literal-fs-filename */
  const contenido: unknown = existsSync(rutaArchivo)
    ? JSON.parse(readFileSync(rutaArchivo, 'utf-8'))
    : undefined;
  /* eslint-enable security/detect-non-literal-fs-filename */
  return resolverConfiguracion(entorno, contenido, directorioDatos);
}
