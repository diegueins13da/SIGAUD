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
  baseDatos: z
    .object({
      url: z.string().min(1),
      /** Conexión del rol propietario, que solo usan las actualizaciones (10 §5). El servicio no la usa. */
      urlMigraciones: z.string().min(1).optional(),
    })
    .optional(),
  /** Clave de 32 bytes en base64 con la que se cifran los secretos guardados (03 §9, 08 §4). */
  claveMaestra: z.string().min(1).optional(),
  /** Dirección con la que las personas abren SIGAUD; se usa en los enlaces de los correos. */
  urlPublica: z.url().optional(),
  /** Otros orígenes del navegador que pueden llamar a la API (por ejemplo, el servidor de desarrollo). */
  origenesPermitidos: z.array(z.url()).optional(),
  cookiesSeguras: z.boolean().optional(),
  /** `true` si SIGAUD está detrás de un proxy inverso (IIS, Nginx) que informa la IP real en `X-Forwarded-For`. */
  confiarEnProxy: z.boolean().optional(),
  /** Carpeta con la interfaz compilada (`index.html` y `assets/`); por defecto la de `apps/web/dist`. */
  directorioInterfaz: z.string().min(1).optional(),
});

const LONGITUD_CLAVE_MAESTRA_BYTES = 32;

/** Decodifica la clave maestra y exige que mida exactamente 32 bytes (AES-256). */
function decodificarClaveMaestra(base64: string): Buffer {
  const clave = Buffer.from(base64, 'base64');
  if (clave.length !== LONGITUD_CLAVE_MAESTRA_BYTES) {
    throw new Error('La clave maestra debe ser de 32 bytes codificados en base64');
  }
  return clave;
}

export interface ConfiguracionAplicacion {
  /** `instalacion` mientras no haya base de datos configurada (asistente /instalacion, T-201). */
  modo: 'instalacion' | 'normal';
  puerto: number;
  anfitrion: string;
  directorioDatos: string;
  nivelRegistro: (typeof NIVELES_REGISTRO)[number];
  zonaHoraria: string;
  urlBaseDatos: string | undefined;
  /**
   * Conexión del rol propietario, que lee todas las tablas: solo la usan los respaldos (`pg_dump`). `undefined` si la
   * instalación no creó ese rol; entonces se respalda con la conexión de la aplicación.
   */
  urlRespaldos: string | undefined;
  /** Clave de cifrado de los secretos; obligatoria en modo normal. */
  claveMaestra: Buffer | undefined;
  /** Dirección pública de SIGAUD, sin barra final. */
  urlPublica: string;
  /** Orígenes del navegador aceptados en las peticiones que cambian datos (protección CSRF). */
  origenesPermitidos: readonly string[];
  /** `true` marca las cookies como `Secure`; solo se desactiva en pruebas con HTTP plano. */
  cookiesSeguras: boolean;
  /**
   * Solo con `true` se toma la IP de `X-Forwarded-For`. Por defecto `false`: sin proxy esa cabecera la escribe
   * cualquiera y falsificaría la IP del límite de ingresos y de la bitácora (SEC-02).
   */
  confiarEnProxy: boolean;
  /** Carpeta de la interfaz compilada indicada por la persona que instala; `undefined` usa la del paquete. */
  directorioInterfaz: string | undefined;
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

  const claveBase64 = entorno.SIGAUD_CLAVE_MAESTRA ?? archivo.claveMaestra;
  const urlPublica = (
    entorno.SIGAUD_URL_PUBLICA ??
    archivo.urlPublica ??
    'https://localhost'
  ).replace(/\/+$/, '');
  const origenesAdicionales =
    entorno.SIGAUD_ORIGENES_PERMITIDOS?.split(',')
      .map((origen) => origen.trim())
      .filter((origen) => origen !== '') ??
    archivo.origenesPermitidos ??
    [];

  return {
    modo: urlBaseDatos ? 'normal' : 'instalacion',
    puerto,
    anfitrion: entorno.SIGAUD_ANFITRION ?? archivo.anfitrion ?? '127.0.0.1',
    directorioDatos,
    nivelRegistro,
    zonaHoraria: entorno.SIGAUD_ZONA_HORARIA ?? archivo.zonaHoraria ?? 'America/Guayaquil',
    urlBaseDatos,
    urlRespaldos: archivo.baseDatos?.urlMigraciones,
    claveMaestra: claveBase64 ? decodificarClaveMaestra(claveBase64) : undefined,
    urlPublica,
    origenesPermitidos: [
      new URL(urlPublica).origin,
      ...origenesAdicionales.map((o) => new URL(o).origin),
    ],
    cookiesSeguras: entorno.SIGAUD_COOKIES_SEGURAS
      ? entorno.SIGAUD_COOKIES_SEGURAS !== 'no'
      : (archivo.cookiesSeguras ?? true),
    confiarEnProxy: entorno.SIGAUD_CONFIAR_EN_PROXY
      ? entorno.SIGAUD_CONFIAR_EN_PROXY === 'si'
      : (archivo.confiarEnProxy ?? false),
    directorioInterfaz: entorno.SIGAUD_DIRECTORIO_INTERFAZ ?? archivo.directorioInterfaz,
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
