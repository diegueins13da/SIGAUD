import { readFileSync } from 'node:fs';

/** Lee la versión del `package.json` de la API; si no se puede leer, devuelve "0.0.0". */
function leerVersion(): string {
  try {
    // La ruta es fija y relativa a este mismo módulo; no depende de datos del usuario.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const contenido = readFileSync(new URL('../package.json', import.meta.url), 'utf-8');
    const paquete = JSON.parse(contenido) as { version?: string };
    return paquete.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const VERSION_APLICACION = leerVersion();
