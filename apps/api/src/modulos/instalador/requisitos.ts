import { randomUUID } from 'node:crypto';
import { mkdirSync, statfsSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Requisito } from '@sigaud/shared';
import { localizarDirectorioMigraciones } from './aplicador-migraciones.js';

const VERSION_MINIMA_NODE = 22;
const GIGABYTE = 1024 ** 3;
/** 10 §2: el servidor necesita 20 GB libres; por debajo de 5 GB la instalación no es viable. */
const ESPACIO_RECOMENDADO_GB = 20;
const ESPACIO_MINIMO_GB = 5;

export interface EntradaRequisitos {
  readonly directorioDatos: string;
  readonly anfitrion: string;
  readonly puerto: number;
  readonly zonaHoraria: string;
  /** Versión de Node (`process.versions.node`); se inyecta para poder probarla. */
  readonly versionNode?: string;
}

const ANFITRIONES_LOCALES = new Set(['127.0.0.1', 'localhost', '::1']);

function comprobarNode(version: string): Requisito {
  const principal = Number.parseInt(version, 10);
  return principal >= VERSION_MINIMA_NODE
    ? { clave: 'node', estado: 'ok', detalle: `Node.js ${version}` }
    : {
        clave: 'node',
        estado: 'error',
        detalle: `Node.js ${version}: se requiere la versión ${String(VERSION_MINIMA_NODE)} o superior`,
      };
}

/** Prueba real de escritura: crea y borra un archivo en la carpeta de datos. */
function comprobarEscritura(directorioDatos: string): Requisito {
  try {
    /* eslint-disable security/detect-non-literal-fs-filename -- la ruta sale de la configuración del servicio */
    mkdirSync(directorioDatos, { recursive: true });
    const archivoPrueba = path.join(directorioDatos, `.prueba-${randomUUID()}`);
    writeFileSync(archivoPrueba, 'sigaud');
    unlinkSync(archivoPrueba);
    /* eslint-enable security/detect-non-literal-fs-filename */
    return { clave: 'escritura_datos', estado: 'ok', detalle: directorioDatos };
  } catch (error) {
    return {
      clave: 'escritura_datos',
      estado: 'error',
      detalle: `No se puede escribir en ${directorioDatos}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function comprobarEspacio(directorioDatos: string): Requisito {
  try {
    const sistema = statfsSync(directorioDatos);
    const libresGb = Math.floor((sistema.bavail * sistema.bsize) / GIGABYTE);
    const detalle = `${String(libresGb)} GB libres`;
    if (libresGb >= ESPACIO_RECOMENDADO_GB)
      return { clave: 'espacio_disco', estado: 'ok', detalle };
    if (libresGb >= ESPACIO_MINIMO_GB) {
      return {
        clave: 'espacio_disco',
        estado: 'advertencia',
        detalle: `${detalle}; se recomiendan ${String(ESPACIO_RECOMENDADO_GB)} GB`,
      };
    }
    return {
      clave: 'espacio_disco',
      estado: 'error',
      detalle: `${detalle}; se necesitan al menos ${String(ESPACIO_MINIMO_GB)} GB`,
    };
  } catch (error) {
    return {
      clave: 'espacio_disco',
      estado: 'advertencia',
      detalle: `No se pudo medir el espacio: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Paso 2 del asistente (10 §3.4): revisa lo que depende de este servidor. Lo que depende de la base
 * de datos (versión de PostgreSQL, hora del servidor de base de datos) se revisa al probar la conexión.
 */
export function comprobarRequisitos(entrada: EntradaRequisitos): Requisito[] {
  const requisitos: Requisito[] = [
    comprobarNode(entrada.versionNode ?? process.versions.node),
    comprobarEscritura(entrada.directorioDatos),
    comprobarEspacio(entrada.directorioDatos),
    localizarDirectorioMigraciones()
      ? { clave: 'migraciones', estado: 'ok', detalle: 'Migraciones del paquete encontradas' }
      : {
          clave: 'migraciones',
          estado: 'error',
          detalle: 'No se encontró la carpeta de migraciones',
        },
    ANFITRIONES_LOCALES.has(entrada.anfitrion)
      ? {
          clave: 'puerto',
          estado: 'advertencia',
          detalle: `Escuchando solo en ${entrada.anfitrion}:${String(entrada.puerto)}; otras computadoras no podrán abrir SIGAUD hasta cambiar el anfitrión`,
        }
      : {
          clave: 'puerto',
          estado: 'ok',
          detalle: `Escuchando en ${entrada.anfitrion}:${String(entrada.puerto)}`,
        },
    {
      clave: 'hora',
      estado: 'ok',
      detalle: `${new Date().toISOString()} (zona horaria ${entrada.zonaHoraria}); verifique que esté sincronizada por NTP`,
    },
  ];
  return requisitos;
}

/** `true` si algún requisito impide continuar. */
export function hayErroresBloqueantes(requisitos: readonly Requisito[]): boolean {
  return requisitos.some((requisito) => requisito.estado === 'error');
}
