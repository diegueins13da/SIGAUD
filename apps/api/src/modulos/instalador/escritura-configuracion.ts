import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NOMBRE_ARCHIVO_CONFIGURACION } from '../../configuracion/configuracion.js';
import { NOMBRE_ARCHIVO_BLOQUEO, NOMBRE_ARCHIVO_TOKEN } from './token-instalacion.servicio.js';

export interface DatosConfiguracionFinal {
  readonly urlBaseDatos: string;
  /** Conexión del rol propietario, que usan las actualizaciones (10 §5). */
  readonly urlMigraciones: string | undefined;
  readonly claveMaestraBase64: string;
  readonly urlPublica: string;
  readonly zonaHoraria: string;
}

/**
 * Último paso del asistente (10 §3.4): escribe `sigaud.configuracion.json` con permiso solo del
 * propietario y crea `instalacion.bloqueo`, que desactiva el asistente para siempre. La escritura es
 * atómica (archivo temporal y renombrado) para no dejar una configuración a medias si se corta la luz.
 * Conserva lo que ya hubiera en el archivo (por ejemplo, el puerto que dejó el instalador del sistema).
 */
export function escribirConfiguracionFinal(
  directorioDatos: string,
  datos: DatosConfiguracionFinal,
): void {
  /* eslint-disable security/detect-non-literal-fs-filename -- la ruta sale de la configuración del servicio */
  mkdirSync(directorioDatos, { recursive: true });
  const rutaConfiguracion = path.join(directorioDatos, NOMBRE_ARCHIVO_CONFIGURACION);

  const previa: Record<string, unknown> = existsSync(rutaConfiguracion)
    ? (JSON.parse(readFileSync(rutaConfiguracion, 'utf-8')) as Record<string, unknown>)
    : {};
  const protocolo = new URL(datos.urlPublica).protocol;
  const nueva = {
    ...previa,
    baseDatos: {
      url: datos.urlBaseDatos,
      ...(datos.urlMigraciones !== undefined ? { urlMigraciones: datos.urlMigraciones } : {}),
    },
    claveMaestra: datos.claveMaestraBase64,
    urlPublica: datos.urlPublica.replace(/\/+$/, ''),
    zonaHoraria: datos.zonaHoraria,
    cookiesSeguras: protocolo === 'https:',
  };

  const temporal = `${rutaConfiguracion}.tmp`;
  writeFileSync(temporal, `${JSON.stringify(nueva, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporal, rutaConfiguracion);

  writeFileSync(
    path.join(directorioDatos, NOMBRE_ARCHIVO_BLOQUEO),
    `Instalación terminada el ${new Date().toISOString()}\n`,
    { mode: 0o600 },
  );
  rmSync(path.join(directorioDatos, NOMBRE_ARCHIVO_TOKEN), { force: true });
  /* eslint-enable security/detect-non-literal-fs-filename */
}
