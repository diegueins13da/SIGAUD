import {
  COLOR_LINEA,
  COLOR_MARCA,
  COLOR_SUAVE,
  fecha,
  generarPdf,
  type Content,
  type TableCell,
} from './exportar-pdf.js';
import { textoSeguro } from './exportar-xlsx.js';
import { celda, escribirLibro, type EstiloCelda, type HojaDeLibro } from './libro-excel.js';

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

const COLOR_ENCABEZADO = '#0B3B3C';
const COLOR_TEXTO = '#FFFFFF';

const vacia = (seccion: SeccionDeDocumento): boolean =>
  (seccion.pares?.length ?? 0) === 0 &&
  (seccion.lista?.length ?? 0) === 0 &&
  (seccion.tabla?.filas.length ?? 0) === 0;

/** Nombre de hoja válido en Excel: 31 caracteres como máximo y sin `: \ / ? * [ ]`. */
const nombreDeHoja = (titulo: string): string =>
  titulo.replaceAll(/[:\\/?*[\]]/g, ' ').slice(0, 31);

export async function documentoAExcel(documento: DocumentoDeReporte): Promise<Buffer> {
  const estiloEncabezado: EstiloCelda = {
    fontWeight: 'bold',
    textColor: COLOR_TEXTO,
    backgroundColor: COLOR_ENCABEZADO,
    alignVertical: 'center',
    wrap: true,
    height: 24,
  };
  const resumen: HojaDeLibro['data'] = [
    [
      celda(textoSeguro(documento.titulo), {
        fontSize: 16,
        fontWeight: 'bold',
        textColor: COLOR_ENCABEZADO,
      }),
    ],
    [celda(textoSeguro(documento.subtitulo), { fontSize: 12 })],
    [
      celda(
        textoSeguro(
          `${documento.organizacion} · generado el ${documento.generadoEn.slice(0, 16).replace('T', ' ')} por ${documento.generadoPor}`,
        ),
      ),
    ],
    [],
  ];

  const usadas = new Set(['Resumen']);
  const hojasDeTablas: HojaDeLibro[] = [];
  for (const seccion of documento.secciones) {
    resumen.push([
      celda(seccion.titulo, {
        fontWeight: 'bold',
        fontSize: 12,
        textColor: COLOR_TEXTO,
        backgroundColor: COLOR_ENCABEZADO,
      }),
      celda('', { backgroundColor: COLOR_ENCABEZADO }),
    ]);
    for (const [etiqueta, valor] of seccion.pares ?? []) {
      resumen.push([
        celda(etiqueta, { fontWeight: 'bold' }),
        celda(textoSeguro(valor), { wrap: true, alignVertical: 'top', align: 'left' }),
      ]);
    }
    for (const texto of seccion.lista ?? []) {
      resumen.push([
        celda(`• ${textoSeguro(texto)}`, {
          columnSpan: 2,
          wrap: true,
          alignVertical: 'top',
          height: Math.max(18, Math.ceil(texto.length / 95) * 16),
        }),
      ]);
    }
    if (seccion.tabla) {
      resumen.push([
        celda(
          seccion.tabla.filas.length === 0
            ? (seccion.vacio ?? 'Sin registros.')
            : `${String(seccion.tabla.filas.length)} registros: ver la hoja «${nombreDeHoja(seccion.titulo)}».`,
        ),
      ]);
    } else if (vacia(seccion)) {
      resumen.push([celda(seccion.vacio ?? 'Sin registros.')]);
    }
    resumen.push([]);

    const tabla = seccion.tabla;
    if (tabla && tabla.filas.length > 0) {
      let nombre = nombreDeHoja(seccion.titulo);
      while (usadas.has(nombre)) nombre = `${nombre.slice(0, 28)} ${String(usadas.size)}`;
      usadas.add(nombre);
      const filas: HojaDeLibro['data'] = [
        tabla.encabezado.map((titulo) => celda(titulo, estiloEncabezado)),
        ...tabla.filas.map((fila) =>
          fila.map((texto) => celda(textoSeguro(texto), { alignVertical: 'top', wrap: true })),
        ),
      ];
      hojasDeTablas.push({
        sheet: nombre,
        data: filas,
        columns: tabla.encabezado.map((titulo, indice) => {
          const mayor = Math.max(
            titulo.length,
            ...tabla.filas.map((fila) => (fila.at(indice) ?? '').length),
          );
          return { width: Math.min(60, Math.max(10, mayor + 2)) };
        }),
        stickyRowsCount: 1,
        autoFilter: { row: 1, columns: [1, tabla.encabezado.length] },
        orientation: 'landscape',
      });
    }
  }
  resumen.push([celda(textoSeguro(documento.nota), { fontStyle: 'italic', fontSize: 9 })]);

  return escribirLibro(
    [
      {
        sheet: 'Resumen',
        data: resumen,
        columns: [{ width: 38 }, { width: 72 }],
        showGridLines: false,
      },
      ...hojasDeTablas,
    ],
    {
      creator: documento.organizacion,
      created: new Date(documento.generadoEn),
      title: documento.titulo,
    },
  );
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
