// Base de datos PostgreSQL de desarrollo, propia del proyecto (no toca otros servidores).
//   node scripts/dev-db.mjs start | stop | status
// Usa los binarios de PostgreSQL de PG_BIN, del PATH o de la instalación estándar de Windows.
// Datos en .pgdev/ (ignorado por git), puerto 5433, usuario "sigaud" sin contraseña, solo local.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, '.pgdev');
const port = process.env.SIGAUD_DEV_DB_PORT ?? '5433';
const exe = process.platform === 'win32' ? '.exe' : '';

function findBin() {
  const candidates = [
    process.env.PG_BIN,
    ...['18', '17', '16', '15'].map((v) => `C:\\Program Files\\PostgreSQL\\${v}\\bin`),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (existsSync(path.join(dir, `pg_ctl${exe}`))) return dir;
  }
  return null; // usar el PATH
}

const bin = findBin();
const tool = (name) => (bin ? path.join(bin, `${name}${exe}`) : name);

function run(name, args, { quiet = false } = {}) {
  const result = spawnSync(tool(name), args, { stdio: quiet ? 'ignore' : 'inherit' });
  if (result.error) {
    console.error(`No se encontró ${name}. Defina PG_BIN con la carpeta bin de PostgreSQL.`);
    process.exit(1);
  }
  return result.status ?? 1;
}

const command = process.argv[2];
if (command === 'start') {
  if (!existsSync(path.join(dataDir, 'PG_VERSION'))) {
    const status = run('initdb', [
      '-D',
      dataDir,
      '-U',
      'sigaud',
      '--auth=trust',
      '-E',
      'UTF8',
      '--locale=C',
    ]);
    if (status !== 0) process.exit(status);
  }
  // stdio ignorado: pg_ctl no debe quedar atado a la terminal.
  const status = run(
    'pg_ctl',
    [
      '-D',
      dataDir,
      '-o',
      `-p ${port} -c listen_addresses=127.0.0.1`,
      '-l',
      path.join(dataDir, 'server.log'),
      '-w',
      'start',
    ],
    { quiet: true },
  );
  if (status !== 0 && run('pg_ctl', ['-D', dataDir, 'status'], { quiet: true }) !== 0)
    process.exit(status);
  for (const database of ['sigaud_dev', 'sigaud_shadow']) {
    run(
      'psql',
      [
        '-h',
        '127.0.0.1',
        '-p',
        port,
        '-U',
        'sigaud',
        '-d',
        'postgres',
        '-c',
        `CREATE DATABASE ${database}`,
      ],
      {
        quiet: true,
      },
    );
  }
  console.log(
    `PostgreSQL de desarrollo listo en 127.0.0.1:${port} (bases sigaud_dev y sigaud_shadow).`,
  );
} else if (command === 'stop') {
  process.exit(run('pg_ctl', ['-D', dataDir, '-m', 'fast', 'stop'], { quiet: true }));
} else if (command === 'status') {
  process.exit(run('pg_ctl', ['-D', dataDir, 'status']));
} else {
  console.error('Uso: node scripts/dev-db.mjs start | stop | status');
  process.exit(1);
}
