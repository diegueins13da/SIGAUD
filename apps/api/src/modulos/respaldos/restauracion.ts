import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { descifrarArchivo, esArchivoCifrado } from '../../comun/cifrado-archivo.js';
import {
  ejecutarProceso,
  localizarHerramientaPostgres,
} from '../../comun/herramientas-postgres.js';
import { datosDeConexion } from '../../dominio/respaldos.js';

export interface OpcionesRestauracion {
  /** Archivo `.dump` o `.dump.cifrado` generado por SIGAUD. */
  readonly archivo: string;
  /** Frase de paso, obligatoria si el archivo está cifrado. */
  readonly frase?: string;
  /** Conexión con permiso para crear bases (el rol propietario o un administrador de PostgreSQL). */
  readonly urlAdministracion: string;
  /** Nombre de la base nueva, por ejemplo `sigaud_restauracion_20261123`. Debe no existir. */
  readonly nombreBase: string;
}

export interface ResultadoRestauracion {
  readonly nombreBase: string;
  readonly tablas: number;
  readonly usuarios: number | null;
  /** Mensajes de `pg_restore` que no impidieron restaurar (por ejemplo, roles que no existen en este servidor). */
  readonly advertencias: string;
}

const NOMBRE_BASE_VALIDO = /^[a-z][a-z0-9_]{2,62}$/;

function conectar(url: string, baseDatos?: string): pg.Client {
  const datos = datosDeConexion(url);
  return new pg.Client({
    host: datos.anfitrion,
    port: Number(datos.puerto),
    user: datos.usuario,
    ...(datos.contrasena !== undefined ? { password: datos.contrasena } : {}),
    database: baseDatos ?? datos.baseDatos,
  });
}

/**
 * Restaura un respaldo **en una base nueva**: nunca toca la que está en uso (10 §6). Quien restaura revisa la base
 * nueva y, si es la correcta, apunta SIGAUD a ella. Mantiene los permisos (`GRANT`) del respaldo para conservar las
 * tablas de solo inserción, y no los dueños, porque en otro servidor el rol propietario puede llamarse distinto.
 */
export async function restaurarRespaldo(
  opciones: OpcionesRestauracion,
): Promise<ResultadoRestauracion> {
  if (!NOMBRE_BASE_VALIDO.test(opciones.nombreBase)) {
    throw new Error('El nombre de la base nueva solo admite minúsculas, números y guion bajo');
  }
  const pgRestore = localizarHerramientaPostgres('pg_restore');
  if (!pgRestore) {
    throw new Error('No se encontró pg_restore: instale las herramientas cliente de PostgreSQL');
  }

  const carpetaTemporal = await mkdtemp(path.join(tmpdir(), 'sigaud-restauracion-'));
  try {
    let archivoPlano = opciones.archivo;
    if (await esArchivoCifrado(opciones.archivo)) {
      if (!opciones.frase) throw new Error('El respaldo está cifrado: indique la frase de paso');
      archivoPlano = path.join(carpetaTemporal, 'respaldo.dump');
      await descifrarArchivo(opciones.archivo, archivoPlano, opciones.frase);
    }

    const administrador = conectar(opciones.urlAdministracion);
    await administrador.connect();
    try {
      // El nombre ya se validó con una lista cerrada de caracteres: no hay nada que escapar.
      await administrador.query(`CREATE DATABASE "${opciones.nombreBase}"`);
    } finally {
      await administrador.end();
    }

    const datos = datosDeConexion(opciones.urlAdministracion);
    const resultado = await ejecutarProceso(
      pgRestore,
      [
        '--no-owner',
        '--no-password',
        '--host',
        datos.anfitrion,
        '--port',
        datos.puerto,
        '--username',
        datos.usuario,
        '--dbname',
        opciones.nombreBase,
        archivoPlano,
      ],
      { entorno: datos.contrasena !== undefined ? { PGPASSWORD: datos.contrasena } : {} },
    );

    const nueva = conectar(opciones.urlAdministracion, opciones.nombreBase);
    await nueva.connect();
    try {
      const tablas = await nueva.query<{ total: string }>(
        `SELECT count(*)::text AS total FROM information_schema.tables WHERE table_schema = 'public'`,
      );
      const total = Number(tablas.rows[0]?.total ?? '0');
      if (total === 0) {
        throw new Error(
          `La restauración no dejó tablas en ${opciones.nombreBase}:\n${resultado.errores.slice(-600)}`,
        );
      }
      let usuarios: number | null = null;
      try {
        const filas = await nueva.query<{ total: string }>(
          'SELECT count(*)::text AS total FROM usuarios',
        );
        usuarios = Number(filas.rows[0]?.total ?? '0');
      } catch {
        usuarios = null;
      }
      return {
        nombreBase: opciones.nombreBase,
        tablas: total,
        usuarios,
        advertencias: resultado.codigoSalida === 0 ? '' : resultado.errores.trim().slice(-1200),
      };
    } finally {
      await nueva.end();
    }
  } finally {
    await rm(carpetaTemporal, { recursive: true, force: true });
  }
}
