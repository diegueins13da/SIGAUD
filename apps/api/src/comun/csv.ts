/**
 * CSV para Excel en configuración española: UTF-8 con marca de orden de bytes (para que abra bien las tildes),
 * separador punto y coma (en Ecuador Excel espera ";"; con coma todo cae en una sola columna), líneas con CRLF
 * y protección contra la inyección de fórmulas. Ver ADR-075.
 */

const MARCA_UTF8 = String.fromCodePoint(0xfeff);
export const SEPARADOR_CSV = ';';

/**
 * Celda de un CSV. Las comillas se duplican y, si el texto empieza como una fórmula (`=`, `+`, `-`, `@`),
 * se le antepone un apóstrofo para que Excel no lo ejecute.
 */
export function celdaCsv(valor: string | null | undefined): string {
  const texto = valor ?? '';
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replaceAll('"', '""')}"`;
}

/** Una tabla como CSV con su encabezado. */
export function tablaACsv(
  encabezado: readonly string[],
  filas: readonly (readonly (string | null | undefined)[])[],
): string {
  const lineas = [encabezado, ...filas].map((fila) => fila.map(celdaCsv).join(SEPARADOR_CSV));
  return `${MARCA_UTF8}${lineas.join('\r\n')}\r\n`;
}
