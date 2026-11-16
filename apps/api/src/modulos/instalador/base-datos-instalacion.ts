import { randomBytes } from 'node:crypto';
import type { EntradaAplicarBaseDatos, EntradaConexionBaseDatos } from '@sigaud/shared';
import pg from 'pg';
import { aplicarMigraciones, localizarDirectorioMigraciones } from './aplicador-migraciones.js';

const { Client } = pg;

/** Versión mínima de PostgreSQL que soporta el producto (RNF-02). */
export const VERSION_MINIMA_POSTGRESQL = 15;

/** Tablas de solo inserción: además del trigger, la aplicación no recibe permiso para modificarlas (04 §6). */
const TABLAS_SOLO_INSERCION = [
  'bitacora',
  'historial_cambios_plan',
  'eventos_hallazgo',
  'accesos_evidencia',
  'instantaneas_indicador',
];

/** Entrecomilla un identificador de PostgreSQL. Los nombres ya se validan en el esquema; esto es una segunda barrera. */
export function entrecomillar(identificador: string): string {
  if (!/^[a-z_][a-z0-9_]{0,62}$/i.test(identificador)) {
    throw new Error(`Identificador no permitido: ${identificador}`);
  }
  return `"${identificador.replaceAll('"', '""')}"`;
}

function opcionesSsl(ssl: EntradaConexionBaseDatos['ssl']): pg.ClientConfig['ssl'] {
  if (ssl === 'no') return false;
  return { rejectUnauthorized: ssl === 'si' };
}

export function construirUrl(
  conexion: Pick<EntradaConexionBaseDatos, 'servidor' | 'puerto' | 'ssl'>,
  usuario: string,
  contrasena: string,
  baseDatos: string,
): string {
  const url = new URL('postgresql://localhost');
  url.hostname = conexion.servidor;
  url.port = String(conexion.puerto);
  url.username = usuario;
  url.password = contrasena;
  url.pathname = `/${baseDatos}`;
  if (conexion.ssl !== 'no')
    url.searchParams.set('sslmode', conexion.ssl === 'si' ? 'require' : 'no-verify');
  return url.toString();
}

async function conectar(conexion: EntradaConexionBaseDatos, baseDatos: string): Promise<pg.Client> {
  const cliente = new Client({
    host: conexion.servidor,
    port: conexion.puerto,
    user: conexion.usuario,
    password: conexion.contrasena,
    database: baseDatos,
    ssl: opcionesSsl(conexion.ssl),
    connectionTimeoutMillis: 8_000,
  });
  await cliente.connect();
  return cliente;
}

export interface ResultadoPruebaBaseDatos {
  readonly conectado: boolean;
  readonly mensaje: string;
  readonly version?: string;
  readonly versionSoportada?: boolean;
  /** Puede crear roles y bases: con esto el asistente ofrece crear `propietario` y `aplicacion`. */
  readonly puedeCrearRoles?: boolean;
  readonly puedeCrearBaseDatos?: boolean;
  readonly existeBaseDatos?: boolean;
  /** La base ya tiene tablas de SIGAUD: se continúa sin repetir lo ya aplicado. */
  readonly tieneTablas?: boolean;
  /** Diferencia entre el reloj del servidor de base de datos y el de SIGAUD, en segundos. */
  readonly desfaseRelojSegundos?: number;
}

/** Paso 3: prueba la conexión y averigua qué puede hacer la cuenta. No modifica nada. */
export async function probarConexion(
  conexion: EntradaConexionBaseDatos,
): Promise<ResultadoPruebaBaseDatos> {
  let cliente: pg.Client | undefined;
  let existeBaseDatos = true;
  try {
    try {
      cliente = await conectar(conexion, conexion.baseDatos);
    } catch (error) {
      // 3D000: la base indicada no existe; se revisa la cuenta en la base de mantenimiento.
      if ((error as { code?: string }).code !== '3D000') throw error;
      existeBaseDatos = false;
      cliente = await conectar(conexion, 'postgres');
    }
    const informacion = await cliente.query<{
      version: string;
      superusuario: boolean;
      crear_bd: boolean;
      crear_rol: boolean;
      ahora: Date;
    }>(
      `SELECT current_setting('server_version') AS version, r.rolsuper AS superusuario,
              r.rolcreatedb AS crear_bd, r.rolcreaterole AS crear_rol, now() AS ahora
       FROM pg_roles r WHERE r.rolname = current_user`,
    );
    const fila = informacion.rows[0];
    if (!fila) throw new Error('No se pudo leer la información de la cuenta');
    const principal = Number.parseInt(fila.version, 10);

    let tieneTablas = false;
    if (existeBaseDatos) {
      const tablas = await cliente.query<{ cantidad: string }>(
        `SELECT count(*) AS cantidad FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'bitacora'`,
      );
      tieneTablas = Number(tablas.rows[0]?.cantidad ?? 0) > 0;
    }
    return {
      conectado: true,
      mensaje: 'Conexión correcta',
      version: fila.version,
      versionSoportada: principal >= VERSION_MINIMA_POSTGRESQL,
      puedeCrearRoles: fila.superusuario || fila.crear_rol,
      puedeCrearBaseDatos: fila.superusuario || fila.crear_bd,
      existeBaseDatos,
      tieneTablas,
      desfaseRelojSegundos: Math.round((fila.ahora.getTime() - Date.now()) / 1000),
    };
  } catch (error) {
    return {
      conectado: false,
      mensaje: error instanceof Error ? error.message : 'No se pudo conectar',
    };
  } finally {
    await cliente?.end().catch(() => undefined);
  }
}

/** La base de datos ya la usa una instalación de SIGAUD en funcionamiento. */
export class ErrorBaseDatosEnUso extends Error {
  constructor() {
    super('La base de datos ya tiene actividad registrada de una instalación de SIGAUD en uso');
    this.name = 'ErrorBaseDatosEnUso';
  }
}

export interface ResultadoPreparacion {
  /** Conexión que usará el servicio (rol `aplicacion`, o la cuenta indicada si no se crean roles). */
  readonly urlAplicacion: string;
  /** Conexión del rol propietario, para las actualizaciones; solo si se crearon los roles. */
  readonly urlPropietario: string | undefined;
  /** Conexión con la que el asistente siguió trabajando (cuenta indicada por la persona). */
  readonly urlAdministracion: string;
  readonly migracionesAplicadas: string[];
  readonly migracionesPrevias: string[];
}

const generarContrasena = (): string => randomBytes(24).toString('base64url');

/**
 * Pasos 3 y 4: crea la base si falta, aplica las migraciones y, si se pidió, deja la base con el
 * esquema de privilegios de 04 §6: un rol propietario (dueño de los objetos) y un rol de aplicación
 * que solo lee y escribe datos, sin `TRUNCATE`, `ALTER` ni `DROP` y sin poder modificar las tablas
 * de solo inserción.
 */
export async function prepararBaseDatos(
  entrada: EntradaAplicarBaseDatos,
  alProgresar: (mensaje: string, porcentaje: number) => void,
): Promise<ResultadoPreparacion> {
  const { conexion, crearRoles, nombreRolPropietario, nombreRolAplicacion } = entrada;
  const directorio = localizarDirectorioMigraciones();
  if (!directorio) throw new Error('No se encontró la carpeta de migraciones del paquete');

  const bd = entrecomillar(conexion.baseDatos);
  const propietario = entrecomillar(nombreRolPropietario);
  const aplicacion = entrecomillar(nombreRolAplicacion);
  const contrasenaPropietario = generarContrasena();
  const contrasenaAplicacion = generarContrasena();

  alProgresar('Preparando la base de datos', 5);
  const mantenimiento = await conectar(conexion, 'postgres').catch(async () =>
    conectar(conexion, conexion.baseDatos),
  );
  try {
    if (crearRoles) {
      alProgresar('Creando los roles de la base de datos', 12);
      await crearRolSiFalta(mantenimiento, nombreRolPropietario, contrasenaPropietario);
      await crearRolSiFalta(mantenimiento, nombreRolAplicacion, contrasenaAplicacion);
    }
    const existe = await mantenimiento.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      conexion.baseDatos,
    ]);
    if (existe.rowCount === 0) {
      alProgresar('Creando la base de datos', 20);
      await mantenimiento.query(
        `CREATE DATABASE ${bd}${crearRoles ? ` OWNER ${propietario}` : ''}`,
      );
    }
  } finally {
    await mantenimiento.end().catch(() => undefined);
  }

  const trabajo = await conectar(conexion, conexion.baseDatos);
  try {
    const resultado = await aplicarMigraciones(trabajo, directorio, (mensaje, hechas, total) => {
      alProgresar(mensaje, 25 + Math.round((hechas / Math.max(total, 1)) * 55));
    });

    // Protección: el asistente nunca debe reconfigurar una instalación que ya se usa. Las entradas de
    // la bitácora que no son de la instalación indican que alguien ya trabajó en esta base.
    const enUso = await trabajo.query(
      `SELECT 1 FROM bitacora WHERE accion NOT LIKE 'instalacion.%' LIMIT 1`,
    );
    if (enUso.rowCount) throw new ErrorBaseDatosEnUso();

    if (crearRoles) {
      alProgresar('Asignando permisos', 85);
      await asignarPrivilegios(trabajo, bd, propietario, aplicacion);
    }
    alProgresar('Base de datos lista', 100);

    const urlAdministracion = construirUrl(
      conexion,
      conexion.usuario,
      conexion.contrasena,
      conexion.baseDatos,
    );
    return {
      urlAdministracion,
      urlAplicacion: crearRoles
        ? construirUrl(conexion, nombreRolAplicacion, contrasenaAplicacion, conexion.baseDatos)
        : urlAdministracion,
      urlPropietario: crearRoles
        ? construirUrl(conexion, nombreRolPropietario, contrasenaPropietario, conexion.baseDatos)
        : undefined,
      migracionesAplicadas: resultado.aplicadas,
      migracionesPrevias: resultado.yaAplicadas,
    };
  } finally {
    await trabajo.end().catch(() => undefined);
  }
}

/** Crea el rol con contraseña, o solo le cambia la contraseña si ya existía (reintento del asistente). */
async function crearRolSiFalta(
  cliente: pg.Client,
  nombre: string,
  contrasena: string,
): Promise<void> {
  const rol = entrecomillar(nombre);
  const existe = await cliente.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [nombre]);
  // La contraseña va como literal porque CREATE ROLE no admite parámetros; se escapan las comillas.
  const literal = `'${contrasena.replaceAll("'", "''")}'`;
  await cliente.query(
    existe.rowCount === 0
      ? `CREATE ROLE ${rol} LOGIN PASSWORD ${literal} NOSUPERUSER NOCREATEDB NOCREATEROLE`
      : `ALTER ROLE ${rol} LOGIN PASSWORD ${literal}`,
  );
}

async function asignarPrivilegios(
  cliente: pg.Client,
  baseDatos: string,
  propietario: string,
  aplicacion: string,
): Promise<void> {
  const sentencias: string[] = [
    `ALTER DATABASE ${baseDatos} OWNER TO ${propietario}`,
    `ALTER SCHEMA public OWNER TO ${propietario}`,
    `GRANT CONNECT ON DATABASE ${baseDatos} TO ${aplicacion}`,
    `GRANT USAGE ON SCHEMA public TO ${aplicacion}`,
    // pg-boss crea y administra su propio esquema de colas con el rol de la aplicación (ADR-021). Su
    // arranque ejecuta `CREATE SCHEMA IF NOT EXISTS`, que exige CREATE en la base aunque el esquema ya
    // exista. Con eso la aplicación solo puede crear esquemas nuevos: en `public` no puede crear nada.
    `GRANT CREATE ON DATABASE ${baseDatos} TO ${aplicacion}`,
    `CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION ${aplicacion}`,
  ];
  for (const sentencia of sentencias) await cliente.query(sentencia);

  // Cada objeto pasa a ser del rol propietario: así la aplicación no puede alterarlo ni borrarlo.
  await cliente.query(`
    DO $$
    DECLARE objeto record;
    BEGIN
      FOR objeto IN SELECT tablename AS nombre FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO ${propietario.replaceAll('"', '')}', objeto.nombre);
      END LOOP;
      FOR objeto IN SELECT sequencename AS nombre FROM pg_sequences WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER SEQUENCE public.%I OWNER TO ${propietario.replaceAll('"', '')}', objeto.nombre);
      END LOOP;
      FOR objeto IN
        SELECT p.oid::regprocedure::text AS firma FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
      LOOP
        EXECUTE format('ALTER FUNCTION %s OWNER TO ${propietario.replaceAll('"', '')}', objeto.firma);
      END LOOP;
    END $$`);

  const permisos: string[] = [
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${aplicacion}`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${aplicacion}`,
    `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${aplicacion}`,
    // Las tablas de solo inserción no admiten UPDATE ni DELETE ni siquiera por permiso (defensa en profundidad).
    ...TABLAS_SOLO_INSERCION.map(
      (tabla) => `REVOKE UPDATE, DELETE ON ${entrecomillar(tabla)} FROM ${aplicacion}`,
    ),
    // El registro de migraciones es del propietario: la aplicación no lo ve.
    `REVOKE ALL ON "_prisma_migrations" FROM ${aplicacion}`,
    // Lo que el propietario cree en futuras actualizaciones queda con los mismos permisos.
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${propietario} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${aplicacion}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${propietario} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${aplicacion}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${propietario} IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO ${aplicacion}`,
  ];
  for (const sentencia of permisos) await cliente.query(sentencia);
}
