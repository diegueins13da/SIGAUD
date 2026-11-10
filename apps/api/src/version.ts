import { readFileSync } from 'node:fs';

function readVersion(): string {
  try {
    // Ruta fija relativa al propio módulo.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf-8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const APP_VERSION = readVersion();
