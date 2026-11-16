import ExcelJS from 'exceljs';
import {
  COLOR_LINEA,
  COLOR_MARCA,
  COLOR_SUAVE,
  fecha,
  generarPdf,
  type Content,
  type TableCell,
} from './exportar-pdf.js';
import { PAPEL_A4, textoSeguro } from './exportar-xlsx.js';

/**
 * Un reporte ya armado como documento: título, secciones de texto, listas y tablas. Los reportes que no tienen una
 * presentación propia (vencidos y PAAR) se convierten a este formato y comparten el Excel y el PDF, así los tres
 * archivos se parecen y hay un solo lugar donde cuidar la inyección de fórmulas y el acceso del generador de PDF.
 */
export interface TablaDeDocumento {
  readonly encabezado: readonly string[];
  readonly filas: readonly (readonly string[])[];
  /** Anchos del PDF: puntos, `'*'` o `'auto'`. Sin ellos, las columnas se reparten por igual. */
  readonly anchos?: readonly (number | '*' | 'auto')[];
  /** Columnas que se alinean a la derecha (números). */
  readonly numericas?: readonly number[];
}

export interface SeccionDeDocumento {
  readonly titulo: string;
  /** Pares etiqueta y valor (la ficha del reporte o sus indicadores). */
  readonly pares?: readonly (readonly [string, string])[];
  readonly lista?: readonly string[];
  readonly tabla?: TablaDeDocumento;
  /** Texto cuando la sección no tiene nada que mostrar. */
  readonly vacio?: string;
}

export interface DocumentoDeReporte {
  /** Nombre del archivo sin extensión. */
  readonly archivo: string;
  readonly titulo: string;
  readonly subtitulo: string;
  readonly organizacion: string;
  readonly generadoEn: string;
  readonly generadoPor: string;
  readonly horizontal: boolean;
  readonly secciones: readonly SeccionDeDocumento[];
  readonly nota: string;
}

const COLOR_ENCABEZADO = 'FF0B3B3C';
const COLOR_TEXTO = 'FFFFFFFF';

const vacia = (seccion: SeccionDeDocumento): boolean =>
  (seccion.pares?.length ?? 0) === 0 &&
  (seccion.lista?.length ?? 0) === 0 &&
  (seccion.tabla?.filas.length ?? 0) === 0;

/** Nombre de hoja válido en Excel: 31 caracteres como máximo y sin `: \ / ? * [ ]`. */
const nombreDeHoja = (titulo: string): string =>
  titulo.replaceAll(/[:\\/?*[\]]/g, ' ').slice(0, 31);

export async function documentoAExcel(documento: DocumentoDeReporte): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = documento.organizacion;
  libro.created = new Date(documento.generadoEn);
  libro.title = documento.titulo;

  const resumen = libro.addWorksheet('Resumen', {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'portrait',
      paperSize: PAPEL_A4,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  resumen.columns = [{ width: 38 }, { width: 72 }];
  resumen.addRow([textoSeguro(documento.titulo)]).font = {
    size: 16,
    bold: true,
    color: { argb: COLOR_ENCABEZADO },
  };
  resumen.addRow([textoSeguro(documento.subtitulo)]).font = { size: 12 };
  resumen.addRow([
    textoSeguro(
      `${documento.organizacion} · generado el ${documento.generadoEn.slice(0, 16).replace('T', ' ')} por ${documento.generadoPor}`,
    ),
  ]);
  resumen.addRow([]);

  const usadas = new Set(['Resumen']);
  for (const seccion of documento.secciones) {
    const cabecera = resumen.addRow([seccion.titulo]);
    cabecera.font = { bold: true, size: 12, color: { argb: COLOR_TEXTO } };
    for (const columna of [1, 2]) {
      cabecera.getCell(columna).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLOR_ENCABEZADO },
      };
    }
    for (const [etiqueta, valor] of seccion.pares ?? []) {
      const fila = resumen.addRow([etiqueta, textoSeguro(valor)]);
      fila.getCell(1).font = { bold: true };
      fila.getCell(2).alignment = { wrapText: true, vertical: 'top', horizontal: 'left' };
    }
    for (const texto of seccion.lista ?? []) {
      const fila = resumen.addRow([`• ${textoSeguro(texto)}`]);
      resumen.mergeCells(fila.number, 1, fila.number, 2);
      fila.getCell(1).alignment = { wrapText: true, vertical: 'top' };
      fila.height = Math.max(18, Math.ceil(texto.length / 95) * 16);
    }
    if (seccion.tabla) {
      resumen.addRow([
        seccion.tabla.filas.length === 0
          ? (seccion.vacio ?? 'Sin registros.')
          : `${String(seccion.tabla.filas.length)} registros: ver la hoja «${nombreDeHoja(seccion.titulo)}».`,
      ]);
    } else if (vacia(seccion)) {
      resumen.addRow([seccion.vacio ?? 'Sin registros.']);
    }
    resumen.addRow([]);

    const tabla = seccion.tabla;
    if (tabla && tabla.filas.length > 0) {
      let nombre = nombreDeHoja(seccion.titulo);
      while (usadas.has(nombre)) nombre = `${nombre.slice(0, 28)} ${String(usadas.size)}`;
      usadas.add(nombre);
      const hoja = libro.addWorksheet(nombre, {
        views: [{ state: 'frozen', ySplit: 1 }],
        pageSetup: {
          orientation: 'landscape',
          paperSize: PAPEL_A4,
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      });
      hoja.addRow([...tabla.encabezado]);
      for (const fila of tabla.filas) {
        const agregada = hoja.addRow(fila.map((celda) => textoSeguro(celda)));
        agregada.alignment = { vertical: 'top', wrapText: true };
      }
      const encabezado = hoja.getRow(1);
      encabezado.font = { bold: true, color: { argb: COLOR_TEXTO } };
      encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_ENCABEZADO } };
      encabezado.alignment = { vertical: 'middle', wrapText: true };
      encabezado.height = 24;
      hoja.columns = tabla.encabezado.map((titulo, indice) => {
        const mayor = Math.max(
          titulo.length,
          ...tabla.filas.map((fila) => (fila.at(indice) ?? '').length),
        );
        return { width: Math.min(60, Math.max(10, mayor + 2)) };
      });
      hoja.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: tabla.encabezado.length },
      };
    }
  }
  resumen.addRow([textoSeguro(documento.nota)]).font = { italic: true, size: 9 };

  return Buffer.from(await libro.xlsx.writeBuffer());
}

function seccionAPdf(seccion: SeccionDeDocumento): Content[] {
  const contenido: Content[] = [
    { text: seccion.titulo, fontSize: 11.5, bold: true, color: COLOR_MARCA, margin: [0, 14, 0, 6] },
  ];
  if (seccion.pares && seccion.pares.length > 0) {
    contenido.push({
      table: {
        widths: ['*', 'auto'],
        body: seccion.pares.map(([etiqueta, valor]): TableCell[] => [
          { text: etiqueta, color: COLOR_SUAVE },
          { text: valor, bold: true },
        ]),
      },
      layout: { hLineColor: () => COLOR_LINEA, vLineWidth: () => 0, hLineWidth: () => 0.5 },
    });
  }
  if (seccion.lista && seccion.lista.length > 0) {
    contenido.push({ ul: [...seccion.lista], lineHeight: 1.2 });
  }
  if (seccion.tabla && seccion.tabla.filas.length > 0) {
    const { encabezado, filas, anchos, numericas = [] } = seccion.tabla;
    contenido.push({
      table: {
        headerRows: 1,
        widths: anchos ? [...anchos] : encabezado.map(() => '*'),
        body: [
          encabezado.map((titulo): TableCell => ({
            text: titulo,
            bold: true,
            color: '#ffffff',
            fillColor: COLOR_MARCA,
            fontSize: 8,
          })),
          ...filas.map((fila) =>
            fila.map((celda, indice): TableCell => ({
              text: celda,
              fontSize: 8,
              ...(numericas.includes(indice) ? { alignment: 'right' } : {}),
            })),
          ),
        ],
      },
      layout: { hLineColor: () => COLOR_LINEA, vLineWidth: () => 0, hLineWidth: () => 0.5 },
    });
  }
  if (vacia(seccion)) {
    contenido.push({ text: seccion.vacio ?? 'Sin registros.', italics: true, color: COLOR_SUAVE });
  }
  return contenido;
}

export async function documentoAPdf(documento: DocumentoDeReporte): Promise<Buffer> {
  return generarPdf({
    pageSize: 'A4',
    pageOrientation: documento.horizontal ? 'landscape' : 'portrait',
    pageMargins: [40, 64, 40, 54],
    defaultStyle: { font: 'Roboto', fontSize: 9.5, lineHeight: 1.15 },
    info: { title: documento.titulo, author: documento.organizacion, subject: documento.subtitulo },
    header: () => ({
      margin: [40, 24, 40, 0],
      columns: [
        { text: documento.organizacion, bold: true, color: COLOR_MARCA },
        { text: documento.titulo, alignment: 'right', color: COLOR_SUAVE },
      ],
    }),
    footer: (pagina: number, paginas: number) => ({
      margin: [40, 12, 40, 0],
      columns: [
        {
          text: `Generado el ${fecha(documento.generadoEn.slice(0, 10))} por ${documento.generadoPor} · Documento generado por SIGAUD`,
          color: COLOR_SUAVE,
          fontSize: 8,
        },
        {
          text: `Página ${String(pagina)} de ${String(paginas)}`,
          alignment: 'right',
          color: COLOR_SUAVE,
          fontSize: 8,
        },
      ],
    }),
    content: [
      { text: documento.titulo, fontSize: 18, bold: true, color: COLOR_MARCA },
      { text: documento.subtitulo, fontSize: 12, margin: [0, 2, 0, 4] },
      ...documento.secciones.flatMap(seccionAPdf),
      {
        text: documento.nota,
        italics: true,
        color: COLOR_SUAVE,
        fontSize: 8,
        margin: [0, 14, 0, 0],
      },
    ],
  });
}
