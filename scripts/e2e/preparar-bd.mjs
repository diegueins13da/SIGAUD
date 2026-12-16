// Prepara la base de pruebas antes de cada corrida de Playwright: la borra, la crea de nuevo,
// aplica las migraciones y carga la demostración. Así cada corrida parte del mismo estado y las
// pruebas que cambian datos (cierres, emisiones) no dependen de corridas anteriores.
//
// Solo trabaja sobre una base llamada «sigaud_e2e»: nunca sobre la de desarrollo ni la de producción.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const carpetaApi = path.join(raiz, 'apps', 'api');

const urlE2e = process.env.SIGAUD_URL_BASE_DATOS_E2E;
if (!urlE2e) {
  console.error(
    'Defina SIGAUD_URL_BASE_DATOS_E2E con la cadena de conexión de la base «sigaud_e2e».',
  );
  process.exit(1);
}
const urlBase = new URL(urlE2e);
if (!/\/sigaud_e2e$/.test(urlBase.pathname)) {
  console.error('La base de pruebas debe llamarse «sigaud_e2e». Corrida cancelada.');
  process.exit(1);
}
const urlAdministracion = new URL(urlE2e);
urlAdministracion.pathname = '/postgres';

/** Busca psql como lo hace scripts/base-datos-desarrollo.mjs: PG_BIN, instalación estándar o PATH. */
function rutaPsql() {
  const extension = process.platform === 'win32' ? '.exe' : '';
  if (process.env.PG_BIN) return path.join(process.env.PG_BIN, `psql${extension}`);
  for (const version of ['18', '17', '16', '15']) {
    const candidata = `C:\\Program Files\\PostgreSQL\\${version}\\bin\\psql.exe`;
    if (process.platform === 'win32' && existsSync(candidata)) return candidata;
  }
  return `psql${extension}`;
}

function ejecutar(orden, argumentos, opciones = {}) {
  const resultado = spawnSync(orden, argumentos, {
    cwd: opciones.cwd ?? raiz,
    stdio: 'inherit',
    shell: opciones.shell ?? false,
    env: { ...process.env, PGCLIENTENCODING: 'UTF8', ...opciones.env },
  });
  if (resultado.status !== 0) {
    console.error(`Falló: ${orden} ${argumentos.join(' ')}`);
    process.exit(resultado.status ?? 1);
  }
}

// 1. Recrear la base vacía (WITH FORCE cierra conexiones que hayan quedado de corridas anteriores).
ejecutar(rutaPsql(), [
  '-v',
  'ON_ERROR_STOP=1',
  '-d',
  urlAdministracion.toString(),
  '-c',
  'DROP DATABASE IF EXISTS sigaud_e2e WITH (FORCE)',
  '-c',
  'CREATE DATABASE sigaud_e2e',
]);

// 2. Aplicar las migraciones. Prisma lee URL_BASE_DATOS; la API lee SIGAUD_URL_BASE_DATOS.
const entornoBase = { URL_BASE_DATOS: urlE2e, SIGAUD_URL_BASE_DATOS: urlE2e };
ejecutar(
  process.execPath,
  [path.join(raiz, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'],
  {
    cwd: carpetaApi,
    env: entornoBase,
  },
);

// 3. Cargar la cooperativa ficticia de demostración (la semilla rechaza una base que no esté vacía).
ejecutar('npm', ['run', 'bd:sembrar:demo', '-w', '@sigaud/api'], { shell: true, env: entornoBase });

console.log('Base de pruebas sigaud_e2e lista.');
