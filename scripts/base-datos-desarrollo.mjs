// Base de datos PostgreSQL de desarrollo, propia del proyecto (no toca otros servidores).
//   node scripts/base-datos-desarrollo.mjs iniciar | detener | estado
// Usa los binarios de PostgreSQL de PG_BIN, del PATH o de la instalación estándar de Windows.
// Los datos quedan en .pgdev/ (ignorado por git), puerto 5433, usuario "sigaud" sin contraseña,
// escuchando solo en 127.0.0.1 (ADR-019).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directorioRaiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directorioDatos = path.join(directorioRaiz, '.pgdev');
const puerto = process.env.SIGAUD_BD_DESARROLLO_PUERTO ?? '5433';
const extension = process.platform === 'win32' ? '.exe' : '';

/** Busca la carpeta `bin` de PostgreSQL; devuelve null si hay que usar el PATH. */
function buscarCarpetaBinarios() {
  const candidatas = [
    process.env.PG_BIN,
    ...['18', '17', '16', '15'].map((version) => `C:\\Program Files\\PostgreSQL\\${version}\\bin`),
  ].filter(Boolean);
  for (const carpeta of candidatas) {
    if (existsSync(path.join(carpeta, `pg_ctl${extension}`))) return carpeta;
  }
  return null;
}

const carpetaBinarios = buscarCarpetaBinarios();
const rutaHerramienta = (nombre) =>
  carpetaBinarios ? path.join(carpetaBinarios, `${nombre}${extension}`) : nombre;

/** Ejecuta una herramienta de PostgreSQL y devuelve su código de salida. */
function ejecutar(nombre, argumentos, { silencioso = false } = {}) {
  const resultado = spawnSync(rutaHerramienta(nombre), argumentos, {
    stdio: silencioso ? 'ignore' : 'inherit',
  });
  if (resultado.error) {
    console.error(`No se encontró ${nombre}. Defina PG_BIN con la carpeta bin de PostgreSQL.`);
    process.exit(1);
  }
  return resultado.status ?? 1;
}

const orden = process.argv[2];
if (orden === 'iniciar') {
  if (!existsSync(path.join(directorioDatos, 'PG_VERSION'))) {
    const codigo = ejecutar('initdb', [
      '-D',
      directorioDatos,
      '-U',
      'sigaud',
      '--auth=trust',
      '-E',
      'UTF8',
      '--locale=C',
    ]);
    if (codigo !== 0) process.exit(codigo);
  }
  // Salida silenciada: pg_ctl no debe quedar atado a la terminal.
  const codigoInicio = ejecutar(
    'pg_ctl',
    [
      '-D',
      directorioDatos,
      '-o',
      `-p ${puerto} -c listen_addresses=127.0.0.1`,
      '-l',
      path.join(directorioDatos, 'servidor.log'),
      '-w',
      'start',
    ],
    { silencioso: true },
  );
  // Si ya estaba encendido, pg_ctl falla pero el servidor está disponible.
  if (
    codigoInicio !== 0 &&
    ejecutar('pg_ctl', ['-D', directorioDatos, 'status'], { silencioso: true }) !== 0
  )
    process.exit(codigoInicio);
  for (const baseDatos of ['sigaud_dev', 'sigaud_shadow']) {
    ejecutar(
      'psql',
      [
        '-h',
        '127.0.0.1',
        '-p',
        puerto,
        '-U',
        'sigaud',
        '-d',
        'postgres',
        '-c',
        `CREATE DATABASE ${baseDatos}`,
      ],
      { silencioso: true },
    );
  }
  console.log(
    `PostgreSQL de desarrollo listo en 127.0.0.1:${puerto} (bases sigaud_dev y sigaud_shadow).`,
  );
} else if (orden === 'detener') {
  process.exit(
    ejecutar('pg_ctl', ['-D', directorioDatos, '-m', 'fast', 'stop'], { silencioso: true }),
  );
} else if (orden === 'estado') {
  process.exit(ejecutar('pg_ctl', ['-D', directorioDatos, 'status']));
} else {
  console.error('Uso: node scripts/base-datos-desarrollo.mjs iniciar | detener | estado');
  process.exit(1);
}
