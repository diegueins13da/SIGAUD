import writeXlsxFile, {
  type Cell,
  type CellObject,
  type FileContent,
  type Meta,
  type Row,
  type SheetOptions,
  type Value,
} from 'write-excel-file/node';

/**
 * Capa delgada sobre `write-excel-file` (MIT, sin código nativo) para armar los libros de Excel de SIGAUD. Reemplaza a
 * ExcelJS, que arrastra `unzipper` con una vulnerabilidad de tipo Zip Slip sin corregir (ADR-080).
 *
 * Solo se escribe: el libro se genera de una vez y nunca se editan archivos existentes. Las fórmulas y el texto
 * enriquecido no se usan, así que cualquier texto que venga de los datos debe pasar por `textoSeguro` antes de llegar
 * aquí (ver `exportar-xlsx.ts`).
 */

/**
 * Estilo de una celda: fuente, relleno, bordes, alineación, altura y formato. `CellStyleProperties` no se reexporta
 * desde el paquete, así que se deriva de `CellObject` quitando el valor.
 */
export type EstiloCelda = Omit<CellObject, 'value' | 'type'>;

/** Una hoja del libro. `autoFilter` (filtros en el encabezado) existe en el motor, aunque los tipos públicos no lo declaren. */
export interface HojaDeLibro extends SheetOptions<FileContent> {
  readonly sheet: string;
  readonly data: Row[];
  readonly autoFilter?: { row: number; columns: [number, number] };
}

/** Una celda con estilo. Sin estilo, un valor simple. `null` deja la celda vacía. */
export function celda(valor: Value | null, estilo: EstiloCelda = {}): Cell {
  if (valor === null) return null;
  if (typeof valor === 'string') return { value: valor, ...estilo };
  if (typeof valor === 'number') return { value: valor, ...estilo };
  if (typeof valor === 'boolean') return { value: valor, ...estilo };
  return { value: valor, ...estilo };
}

/** Escribe el libro completo y devuelve sus bytes. Los metadatos quedan en las propiedades del archivo. */
export async function escribirLibro(hojas: readonly HojaDeLibro[], meta: Meta): Promise<Buffer> {
  return writeXlsxFile([...hojas], { meta }).toBuffer();
}
