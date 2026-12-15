import readXlsxFile from 'read-excel-file/node';
import type { Celda, HojaLeida } from '../../dominio/importacion-plan.js';

/**
 * Lectura de los archivos que se importan al PAAR (RF-14): Excel (`.xlsx`) y CSV. Convierte el archivo en cuadrículas de
 * celdas para que `dominio/importacion-plan` las analice. Pone topes a lo que lee (hojas, filas y columnas) para que un
 * archivo mal hecho o malicioso no pueda agotar la memoria del servicio.
 */

export const TAMANO_MAXIMO_ARCHIVO_IMPORTACION = 5 * 1024 * 1024;
const MAXIMO_HOJAS = 20;
const MAXIMO_FILAS = 3000;
const MAXIMO_COLUMNAS = 60;

export class ArchivoNoLegible extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ArchivoNoLegible';
  }
}

const FIRMA_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
/** Marca de orden de bytes (BOM) con la que Excel reconoce un CSV en UTF-8. */
const MARCA_DE_ORDEN = String.fromCodePoint(0xfeff);

/** Una celda de Excel como valor simple: texto, número, booleano o fecha (que se guarda como AAAA-MM-DD). */
function valorDeCelda(valor: unknown): Celda {
  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean')
    return valor;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return null;
}

async function leerExcel(contenido: Buffer): Promise<HojaLeida[]> {
  let hojas: Awaited<ReturnType<typeof readXlsxFile>>;
  try {
    hojas = await readXlsxFile(contenido);
  } catch {
    throw new ArchivoNoLegible('El archivo no es un libro de Excel válido (.xlsx)');
  }
  return hojas.slice(0, MAXIMO_HOJAS).map((hoja) => {
    const recortadas = hoja.data
      .slice(0, MAXIMO_FILAS)
      .map((fila) => fila.slice(0, MAXIMO_COLUMNAS).map(valorDeCelda));
    // Las filas de Excel pueden tener distinto largo: se completan con vacíos para que tengan el mismo ancho.
    const ancho = recortadas.reduce((maximo, fila) => Math.max(maximo, fila.length), 0);
    const filas: Celda[][] = recortadas.map((fila) => {
      const completa: Celda[] = [...fila];
      while (completa.length < ancho) completa.push(null);
      return completa;
    });
    return { nombre: hoja.sheet, filas };
  });
}

/** CSV (RFC 4180) con coma, punto y coma o tabulación como separador; entiende comillas y saltos de línea dentro de ellas. */
export function leerCsv(texto: string): string[][] {
  const limpio = texto.startsWith(MARCA_DE_ORDEN) ? texto.slice(1) : texto;
  const primera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const candidatos = [';', ',', '\t'] as const;
  const separador = candidatos.reduce<(typeof candidatos)[number]>(
    (mejor, actual) =>
      primera.split(actual).length > primera.split(mejor).length ? actual : mejor,
    ';',
  );
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i += 1) {
    const caracter = limpio.charAt(i);
    if (entreComillas) {
      if (caracter === '"' && limpio.charAt(i + 1) === '"') {
        celda += '"';
        i += 1;
      } else if (caracter === '"') {
        entreComillas = false;
      } else {
        celda += caracter;
      }
    } else if (caracter === '"') {
      entreComillas = true;
    } else if (caracter === separador) {
      fila.push(celda);
      celda = '';
    } else if (caracter === '\n' || caracter === '\r') {
      if (caracter === '\r' && limpio.charAt(i + 1) === '\n') i += 1;
      fila.push(celda);
      celda = '';
      filas.push(fila);
      fila = [];
      if (filas.length >= MAXIMO_FILAS) break;
    } else {
      celda += caracter;
    }
  }
  if (celda !== '' || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas.map((f) => f.slice(0, MAXIMO_COLUMNAS));
}

/** Los números de un CSV llegan como texto: se convierten los que lo son para que el análisis sea el mismo que con Excel. */
function celdaDeCsv(texto: string): Celda {
  const limpio = texto.trim();
  if (limpio === '') return null;
  return /^-?\d+([.,]\d+)?$/.test(limpio) ? Number(limpio.replace(',', '.')) : limpio;
}

/** Lee el archivo según su contenido (no según lo que diga su nombre). */
export async function leerArchivoDeImportacion(
  contenido: Buffer,
  nombre: string,
): Promise<HojaLeida[]> {
  if (contenido.subarray(0, 4).equals(FIRMA_ZIP)) return leerExcel(contenido);
  const extension = nombre.toLowerCase().split('.').at(-1) ?? '';
  if (extension === 'xlsx') {
    // Dice ser Excel pero no empieza como uno.
    throw new ArchivoNoLegible('El archivo no es un libro de Excel válido (.xlsx)');
  }
  if (extension !== 'csv' && extension !== 'txt') {
    throw new ArchivoNoLegible('Use un archivo de Excel (.xlsx) o un CSV');
  }
  if (contenido.includes(0)) throw new ArchivoNoLegible('El archivo no es un CSV de texto');
  const filas = leerCsv(contenido.toString('utf-8')).map((fila) => fila.map(celdaDeCsv));
  return [{ nombre: 'CSV', filas }];
}

/** Plantilla de CSV para importar trabajos: una columna de horas por integrante del equipo. */
export function plantillaActividadesCsv(codigosIntegrantes: readonly string[]): string {
  const columnas = [
    'Código',
    'Trabajo',
    'Objetivo',
    'Periodo',
    ...codigosIntegrantes.map((codigo) => `${codigo} (h)`),
  ];
  return `${MARCA_DE_ORDEN}${columnas.join(';')}\r\n`;
}
