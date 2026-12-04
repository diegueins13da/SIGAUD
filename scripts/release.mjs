// Genera el paquete de publicación de SIGAUD para la plataforma donde se ejecuta (T-701, ADR-066).
//
//   npm run release -- --version 1.0.0
//
// Deja en build/out/:
//   sigaud-<versión>-<plataforma>/   la carpeta lista para ejecutar (`node/node`, `apps/api/dist/principal.js`)
//   sigaud-<versión>-<plataforma>.tar.gz
//   sigaud-<versión>.sha256          huellas de los archivos generados
//
// El servidor de la cooperativa no compila nada: el paquete trae el código ya compilado, las dependencias de
// producción (con los binarios que corresponden a la plataforma de quien lo arma) y el ejecutable de Node.js.
// Por eso el paquete de Windows se arma en Windows y el de Linux en Linux (la CI lo hace en cada una).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const esWindows = process.platform === 'win32';

function argumento(nombre) {
  const posicion = process.argv.indexOf(`--${nombre}`);
  return posicion >= 0 ? process.argv[posicion + 1] : undefined;
}

function ejecutar(comando, argumentos, opciones = {}) {
  console.log(`> ${comando} ${argumentos.join(' ')}`);
  execFileSync(comando, argumentos, {
    stdio: 'inherit',
    cwd: raiz,
    // En Windows `npm` es un .cmd y necesita intérprete.
    shell: esWindows && comando === 'npm',
    ...opciones,
  });
}

const version = argumento('version');
if (!version || !/^\d+\.\d+\.\d+(-[0-9a-z.]+)?$/i.test(version)) {
  console.error('Indique la versión: npm run release -- --version x.y.z');
  process.exit(2);
}
if (Number(process.versions.node.split('.')[0]) < 22) {
  console.error(`Se necesita Node.js 22 o superior (hay ${process.versions.node}).`);
  process.exit(2);
}

const plataforma = `${esWindows ? 'win' : process.platform}-${process.arch}`;
const nombrePaquete = `sigaud-${version}-${plataforma}`;
const salida = path.join(raiz, 'build', 'out');
const destino = path.join(salida, nombrePaquete);
const archivoComprimido = path.join(salida, `${nombrePaquete}.tar.gz`);

console.log(`Armando SIGAUD ${version} para ${plataforma}…`);
rmSync(destino, { recursive: true, force: true });
rmSync(archivoComprimido, { force: true });
mkdirSync(destino, { recursive: true });

// 1. Compilar todo (compartido → API → interfaz) y generar el cliente de Prisma.
ejecutar('npm', ['run', 'bd:generar']);
ejecutar('npm', ['run', 'build']);

// 2. Copiar lo compilado con la misma estructura que el repositorio, para que las rutas relativas del código valgan.
const copiar = (origen, relativoDestino) => {
  const rutaOrigen = path.join(raiz, origen);
  if (!existsSync(rutaOrigen)) throw new Error(`Falta ${origen}: ¿falló la compilación?`);
  cpSync(rutaOrigen, path.join(destino, relativoDestino), { recursive: true });
};
copiar('package-lock.json', 'package-lock.json');
copiar('packages/shared/dist', 'packages/shared/dist');
copiar('apps/api/dist', 'apps/api/dist');
copiar('apps/web/dist', 'apps/web/dist');
// El instalador aplica las migraciones sin la herramienta de Prisma: las lee de esta carpeta (ADR-003).
copiar('apps/api/src/prisma/migraciones', 'apps/api/dist/prisma/migraciones');
rmSync(path.join(destino, 'apps/api/dist/prisma/migraciones/.gitkeep'), { force: true });
// Los archivos de compilación incremental no sirven en el servidor.
for (const sobrante of ['apps/api/dist', 'packages/shared/dist']) {
  rmSync(path.join(destino, sobrante, 'tsconfig.build.tsbuildinfo'), { force: true });
}

// 3. Los `package.json` del paquete: solo lo necesario para instalar las dependencias de producción.
const leer = (relativo) => JSON.parse(readFileSync(path.join(raiz, relativo), 'utf-8'));
const escribir = (relativo, contenido) => {
  const ruta = path.join(destino, relativo);
  mkdirSync(path.dirname(ruta), { recursive: true });
  writeFileSync(ruta, `${JSON.stringify(contenido, null, 2)}\n`);
};
const paqueteRaiz = leer('package.json');
escribir('package.json', {
  name: 'sigaud',
  version,
  private: true,
  type: 'module',
  workspaces: ['packages/shared', 'apps/api'],
  engines: paqueteRaiz.engines,
});
const compartido = leer('packages/shared/package.json');
escribir('packages/shared/package.json', { ...compartido, version, devDependencies: undefined });
const api = leer('apps/api/package.json');
escribir('apps/api/package.json', {
  ...api,
  version,
  scripts: { start: 'node dist/principal.js', 'bd:restaurar': api.scripts['bd:restaurar'] },
  devDependencies: undefined,
});

// 4. Dependencias de producción, exactamente las del `package-lock.json`.
ejecutar('npm', ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
  cwd: destino,
});
// Auditoría de lo que realmente se instala (ADR-073): falla si hay algo grave sin aceptar por escrito.
ejecutar('node', ['scripts/auditar-produccion.mjs', destino]);
// `--ignore-scripts` evita compilar nada en el equipo: el cliente de Prisma generado se copia ya hecho.
for (const relativo of ['node_modules/.prisma', 'node_modules/@prisma/client']) {
  cpSync(path.join(raiz, relativo), path.join(destino, relativo), { recursive: true });
}

// 5. El ejecutable de Node.js con el que se armó el paquete (el servidor no necesita instalar Node).
const carpetaNode = path.join(destino, 'node');
mkdirSync(carpetaNode);
cpSync(process.execPath, path.join(carpetaNode, esWindows ? 'node.exe' : 'node'));
writeFileSync(path.join(destino, 'VERSION'), `${version}\n`);

// 6. Prueba de humo: el paquete arranca solo con lo que trae (sin base de datos entra en modo instalación).
const datosHumo = path.join(salida, `.humo-${process.pid}`);
mkdirSync(datosHumo, { recursive: true });
const salidaHumo = execFileSync(
  path.join(carpetaNode, esWindows ? 'node.exe' : 'node'),
  [
    '--input-type=module',
    '-e',
    `import { cargarConfiguracion } from './apps/api/dist/configuracion/configuracion.js';
     import { localizarDirectorioInterfaz } from './apps/api/dist/interfaz/servir-interfaz.js';
     import { localizarDirectorioMigraciones } from './apps/api/dist/modulos/instalador/aplicador-migraciones.js';
     import { VERSION_APLICACION } from './apps/api/dist/version.js';
     import '@prisma/client';
     const c = cargarConfiguracion({ SIGAUD_DIRECTORIO_DATOS: ${JSON.stringify(datosHumo)} });
     const interfaz = localizarDirectorioInterfaz(undefined);
     const migraciones = localizarDirectorioMigraciones();
     if (!interfaz || !migraciones) throw new Error('Faltan la interfaz o las migraciones en el paquete');
     console.log(JSON.stringify({ modo: c.modo, version: VERSION_APLICACION }));`,
  ],
  { cwd: destino, encoding: 'utf-8' },
);
rmSync(datosHumo, { recursive: true, force: true });
const humo = JSON.parse(salidaHumo.trim().split('\n').at(-1));
if (humo.version !== version || humo.modo !== 'instalacion') {
  throw new Error(`La prueba de humo no dio lo esperado: ${salidaHumo}`);
}
console.log('Prueba de humo correcta: el paquete carga solo con sus propios archivos.');

// 7. Comprimir y calcular la huella.
// Rutas relativas: el `tar` de GNU toma «D:» de una ruta absoluta de Windows por el nombre de un equipo remoto.
ejecutar('tar', ['-czf', `${nombrePaquete}.tar.gz`, nombrePaquete], { cwd: salida });
const huella = createHash('sha256').update(readFileSync(archivoComprimido)).digest('hex');
writeFileSync(
  path.join(salida, `sigaud-${version}-${plataforma}.sha256`),
  `${huella}  ${path.basename(archivoComprimido)}\n`,
);
console.log(`Listo: ${archivoComprimido}\nSHA-256: ${huella}`);
