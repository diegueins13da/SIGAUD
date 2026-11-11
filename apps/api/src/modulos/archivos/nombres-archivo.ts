import path from 'node:path';

/**
 * Reglas puras para guardar archivos en el NAS (03 §7, 08 §5): nombres seguros, lista blanca de
 * extensiones con su tipo MIME y comprobación de que una ruta no se salga de la carpeta raíz.
 */

/** Extensiones permitidas por defecto y el tipo MIME que se registra (el que dice el cliente no se usa). */
export const TIPOS_PERMITIDOS: Readonly<Record<string, string>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  zip: 'application/zip',
  msg: 'application/vnd.ms-outlook',
  eml: 'message/rfc822',
};

const LONGITUD_MAXIMA_NOMBRE = 150;
/** Nombres que Windows reserva: un archivo así no se puede crear en una carpeta compartida. */
const NOMBRES_RESERVADOS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** Extensión en minúsculas y sin punto; cadena vacía si no tiene. */
export function extensionDe(nombre: string): string {
  return path.extname(nombre).slice(1).toLowerCase();
}

export function extensionPermitida(
  nombre: string,
  permitidas: readonly string[] = Object.keys(TIPOS_PERMITIDOS),
): boolean {
  const extension = extensionDe(nombre);
  return extension !== '' && permitidas.includes(extension);
}

/** Tipo MIME que corresponde a la extensión; el genérico si no se conoce. */
export function tipoMimeDe(nombre: string): string {
  return TIPOS_PERMITIDOS[extensionDe(nombre)] ?? 'application/octet-stream';
}

/**
 * Nombre seguro para el disco: sin carpetas, sin caracteres de control ni los que Windows prohíbe,
 * sin puntos ni espacios al final y con una longitud acotada. Conserva la extensión.
 */
export function nombreSeguro(original: string): string {
  // Se queda solo con el último tramo: ni `..\` ni `/` llegan al disco.
  const ultimo = original.split(/[/\\]/).at(-1) ?? '';
  const limpio = ultimo
    // eslint-disable-next-line no-control-regex -- justamente se quitan los caracteres de control
    .replaceAll(/[\u0000-\u001f<>:"|?*]/g, '_')
    .normalize('NFC')
    .replace(/[. ]+$/, '')
    .trim();
  const extension = path.extname(limpio);
  const base = limpio.slice(0, limpio.length - extension.length).trim();
  const baseSegura = NOMBRES_RESERVADOS.test(base) ? `_${base}` : base;
  const resultado = `${baseSegura === '' ? 'archivo' : baseSegura}${extension}`;
  if (resultado.length <= LONGITUD_MAXIMA_NOMBRE) return resultado;
  return `${baseSegura.slice(0, LONGITUD_MAXIMA_NOMBRE - extension.length)}${extension}`;
}

/** Nombre de carpeta a partir de un código (por ejemplo, `INF2026-3`): nunca contiene separadores de ruta. */
export function nombreDeCarpeta(texto: string): string {
  const limpio = texto
    .replaceAll(/[^\p{L}\p{N}._ -]/gu, '_')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 80);
  return limpio === '' ? '_' : limpio;
}

/** Nombre libre en una carpeta: si `informe.pdf` ya existe, `informe (2).pdf`, `informe (3).pdf`… */
export function nombreConNumero(nombre: string, numero: number): string {
  if (numero <= 1) return nombre;
  const extension = path.extname(nombre);
  return `${nombre.slice(0, nombre.length - extension.length)} (${String(numero)})${extension}`;
}

/**
 * Ruta absoluta de `relativa` dentro de `raiz`. Lanza un error si el resultado queda fuera de la raíz
 * (por ejemplo, `..\..\Windows`), aunque la ruta relativa venga de la base de datos.
 */
export function rutaDentroDeRaiz(raiz: string, relativa: string): string {
  const base = path.resolve(raiz);
  const destino = path.resolve(base, relativa);
  if (destino !== base && !destino.startsWith(base + path.sep)) {
    throw new Error('La ruta queda fuera de la carpeta de archivos');
  }
  return destino;
}
