import ExcelJS from 'exceljs';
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

/** Una celda de ExcelJS como valor simple: resultado de la fórmula, texto del enlace o del texto enriquecido. */
function valorDeCelda(valor: ExcelJS.CellValue): Celda {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'string' || typeof valor === 'number' || typeof valor === 'boolean')
    return valor;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if ('richText' in valor) return valor.richText.map((parte) => parte.text).join('');
  if ('result' in valor) {
    const resultado: unknown = valor.result;
    return typeof resultado === 'string' ||
      typeof resultado === 'number' ||
      typeof resultado === 'boolean'
      ? resultado
      : null;
  }
  if ('text' in valor) return typeof valor.text === 'string' ? valor.text : null;
  return null;
}

async function leerExcel(contenido: Buffer): Promise<HojaLeida[]> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(contenido as unknown as ArrayBuffer);
  } catch {
    throw new ArchivoNoLegible('El archivo no es un libro de Excel válido (.xlsx)');
  }
  return libro.worksheets.slice(0, MAXIMO_HOJAS).map((hoja) => {
    const filas: Celda[][] = [];
    const total = Math.min(hoja.rowCount, MAXIMO_FILAS);
    const columnas = Math.min(hoja.columnCount, MAXIMO_COLUMNAS);
    for (let numero = 1; numero <= total; numero += 1) {
      const fila = hoja.getRow(numero);
      const celdas: Celda[] = [];
      for (let columna = 1; columna <= columnas; columna += 1) {
        celdas.push(valorDeCelda(fila.getCell(columna).value));
      }
      filas.push(celdas);
    }
    return { nombre: hoja.name, filas };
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
