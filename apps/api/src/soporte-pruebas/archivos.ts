import { contenidoCoincideConExtension, extensionDe } from '../modulos/archivos/nombres-archivo.js';

const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ENCABEZADOS: Readonly<Record<string, Buffer>> = {
  pdf: Buffer.from('%PDF-1.4\n'),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: Buffer.from([0xff, 0xd8, 0xff]),
  jpeg: Buffer.from([0xff, 0xd8, 0xff]),
  zip: ZIP,
  docx: ZIP,
  xlsx: ZIP,
  pptx: ZIP,
  odt: ZIP,
  ods: ZIP,
  doc: OLE,
  xls: OLE,
  ppt: OLE,
  msg: OLE,
};

/**
 * Las subidas verifican que el contenido corresponda a la extensión (08 §5). Las pruebas que solo necesitan «un archivo»
 * lo arman con este ayudante: si el contenido ya es válido lo deja tal cual (para poder compararlo con lo descargado) y,
 * si no, le antepone el encabezado de su tipo.
 */
export function conFirmaValida(nombre: string, contenido: Buffer | string): Buffer {
  const datos = Buffer.from(contenido);
  const extension = extensionDe(nombre);
  if (contenidoCoincideConExtension(extension, datos)) return datos;
  const encabezado = ENCABEZADOS[extension];
  return encabezado ? Buffer.concat([encabezado, datos]) : datos;
}
