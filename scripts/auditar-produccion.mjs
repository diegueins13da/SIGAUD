// Audita lo que REALMENTE se instala en producción (T-707, ADR-073).
//
//   node scripts/auditar-produccion.mjs <carpeta del paquete>     (la usa `npm run release`)
//
// `npm audit` mira el archivo de bloqueo completo: marca paquetes de desarrollo (la herramienta `prisma`, el lint, …) que
// el paquete de producción nunca instala. Aquí se cruza cada hallazgo con lo que hay de verdad en `node_modules` de la
// carpeta indicada: solo importa lo que está instalado. Falla si hay algo grave expuesto que no esté aceptado por escrito.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Hallazgos que se aceptan, cada uno con la razón. Se revisan al actualizar la dependencia que los trae.
 * Una entrada sin razón no se acepta.
 */
const ACEPTADOS = {
  uuid: 'exceljs solo llama a uuid.v4() sin `buf`; el hallazgo (GHSA-w5hq-g745-h8pq) afecta a v3, v5 y v6 con `buf` y no es alcanzable.',
};

const carpeta = path.resolve(process.argv[2] ?? '.');
const exigirRed = process.argv.includes('--exigir-red');
const esWindows = process.platform === 'win32';

let texto;
try {
  texto = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd: carpeta,
    encoding: 'utf-8',
    shell: esWindows,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch (error) {
  // `npm audit` sale con código 1 cuando encuentra algo, pero imprime el JSON igual.
  texto = typeof error.stdout === 'string' ? error.stdout : '';
}

let informe;
try {
  informe = JSON.parse(texto);
} catch {
  informe = undefined;
}
if (!informe?.vulnerabilities) {
  const mensaje = 'No se pudo consultar la base de avisos de seguridad (¿sin red?).';
  if (exigirRed) {
    console.error(`✗ ${mensaje}`);
    process.exit(1);
  }
  console.warn(`! ${mensaje} Se omite la auditoría de dependencias.`);
  process.exit(0);
}

const graves = new Set(['high', 'critical']);
const expuestos = [];
const ausentes = [];
for (const [nombre, hallazgo] of Object.entries(informe.vulnerabilities)) {
  const instalados = (hallazgo.nodes ?? []).filter((nodo) => existsSync(path.join(carpeta, nodo)));
  if (instalados.length === 0) ausentes.push(nombre);
  else expuestos.push({ nombre, severidad: hallazgo.severity, donde: instalados });
}

console.log(
  `Auditoría de producción: ${String(Object.keys(informe.vulnerabilities).length)} hallazgos en el archivo de bloqueo, ` +
    `${String(ausentes.length)} de paquetes que no se instalan en producción y ${String(expuestos.length)} de paquetes instalados.`,
);
if (ausentes.length > 0) console.log(`  No instalados (se ignoran): ${ausentes.join(', ')}`);

let falla = false;
for (const { nombre, severidad, donde } of expuestos) {
  const hallazgo = informe.vulnerabilities[nombre];
  // Un paquete que solo es vulnerable por otro ya aceptado (exceljs → uuid) hereda esa aceptación.
  const derivadoDeAceptado =
    hallazgo.via.length > 0 && hallazgo.via.every((v) => typeof v === 'string' && ACEPTADOS[v]);
  const razon =
    ACEPTADOS[nombre] ?? (derivadoDeAceptado ? `deriva de ${hallazgo.via.join(', ')}.` : undefined);
  if (razon) {
    console.log(`  Aceptado: ${nombre} (${severidad}) — ${razon}`);
  } else if (graves.has(severidad)) {
    falla = true;
    console.error(`✗ ${nombre} (${severidad}) está instalado en producción: ${donde.join(', ')}`);
  } else {
    console.warn(`! ${nombre} (${severidad}) está instalado en producción: ${donde.join(', ')}`);
  }
}

if (falla) {
  console.error(
    'Hay dependencias graves instaladas en producción. Actualícelas o acéptelas por escrito en ACEPTADOS.',
  );
  process.exit(1);
}
console.log('Auditoría de producción correcta: nada grave instalado sin aceptar.');
