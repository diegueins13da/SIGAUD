// Saca las capturas reales del manual de usuario (T-708) con la aplicación de desarrollo en marcha
// (`npm run dev`, datos de demostración). Uso:
//
//   node scripts/capturar-manual.mjs            # todos los capítulos
//   node scripts/capturar-manual.mjs 03 05      # solo esos capítulos
//
// Las imágenes quedan en md/manual/img/<capítulo>-<n>-<nombre>.png. Cada captura que falla se informa y no detiene
// al resto: se corrige el paso y se vuelve a ejecutar solo ese capítulo.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirNavegador } from './capturas-navegador.mjs';
import { capitulos } from './capturas-capitulos.mjs';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const salida = path.join(raiz, 'md', 'manual', 'img');
const URL_BASE = process.env.SIGAUD_URL ?? 'http://localhost:5173';
const elegidos = process.argv.slice(2);

const { pagina, cerrar } = await abrirNavegador({ ancho: 1366, alto: 860 });
let hechas = 0;
const fallos = [];

/** Entra con un usuario de demostración (contraseña `demo`). */
async function entrar(usuario) {
  await pagina.limpiarSesion();
  await pagina.ir(`${URL_BASE}/ingreso`);
  // Preferencias por persona (menú plegado, etc.): cada captura parte de la pantalla de fábrica.
  await pagina.evaluar('localStorage.clear()');
  await pagina.ir(`${URL_BASE}/ingreso`);
  await pagina.esperarTexto('Ingreso a SIGAUD');
  await pagina.escribir('Usuario', usuario);
  await pagina.escribir('Contraseña', 'demo');
  await pagina.pulsar('Ingresar', { exacto: true });
  await pagina.pausa(1500);
}

try {
  for (const [id, definicion] of Object.entries(capitulos)) {
    if (elegidos.length > 0 && !elegidos.includes(id)) continue;
    console.log(`Capítulo ${id}: ${definicion.titulo}`);
    let contador = 0;
    const contexto = {
      pagina,
      url: (ruta) => `${URL_BASE}${ruta}`,
      entrar,
      /** Captura con un paso previo; si el paso falla, lo anota y sigue. */
      async captura(nombre, paso) {
        contador += 1;
        const archivo = path.join(
          salida,
          `${id}-${String(contador).padStart(2, '0')}-${nombre}.webp`,
        );
        try {
          if (paso) await paso();
          await pagina.capturar(archivo);
          hechas += 1;
          console.log(`  ✓ ${path.basename(archivo)}`);
        } catch (error) {
          fallos.push(`${id}/${nombre}: ${error.message}`);
          console.log(`  ✗ ${nombre}: ${error.message}`);
        }
      },
    };
    try {
      await definicion.ejecutar(contexto);
    } catch (error) {
      fallos.push(`${id}: ${error.message}`);
      console.log(`  ✗ el capítulo se interrumpió: ${error.message}`);
    }
  }
} finally {
  await cerrar();
}
console.log(`\n${String(hechas)} capturas listas, ${String(fallos.length)} con problemas.`);
for (const fallo of fallos) console.log(` - ${fallo}`);
