import { createRequire } from 'node:module';
import path from 'node:path';
import type { RespuestaReporteInforme } from '@sigaud/shared';

/**
 * `pdfmake` no trae tipos y no se agrega `@types/pdfmake` (ADR-047): se describe aquí solo lo que se usa. Un nodo del
 * documento es un texto o un objeto; el generador valida la estructura al armar el PDF.
 */
export type Content = Record<string, unknown>;
export type TableCell = Content;
export interface TDocumentDefinitions extends Record<string, unknown> {
  header?: () => Content;
  footer?: (pagina: number, paginas: number) => Content;
}

const requerir = createRequire(import.meta.url);
/** `pdfmake` 0.3 es un módulo de JavaScript puro con una instancia lista para usar. */
const pdfmake = requerir('pdfmake') as {
  addFonts: (fuentes: Record<string, Record<string, string>>) => void;
  setUrlAccessPolicy: (politica: (url: string) => boolean) => void;
  setLocalAccessPolicy: (politica: (ruta: string) => boolean) => void;
  createPdf: (documento: TDocumentDefinitions) => { getBuffer: () => Promise<Uint8Array> };
};

const CARPETA_FUENTES = path.join(
  path.dirname(requerir.resolve('pdfmake/package.json')),
  'fonts',
  'Roboto',
);
pdfmake.addFonts({
  Roboto: {
    normal: path.join(CARPETA_FUENTES, 'Roboto-Regular.ttf'),
    bold: path.join(CARPETA_FUENTES, 'Roboto-Medium.ttf'),
    italics: path.join(CARPETA_FUENTES, 'Roboto-Italic.ttf'),
    bolditalics: path.join(CARPETA_FUENTES, 'Roboto-MediumItalic.ttf'),
  },
});
// El generador no descarga nada de internet y solo lee las fuentes empaquetadas: una imagen o un enlace dentro de
// un dato no puede hacerle abrir una dirección ni un archivo del servidor (SSRF y lectura de archivos locales).
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((ruta) =>
  path.resolve(ruta).startsWith(path.resolve(CARPETA_FUENTES)),
);

export const COLOR_MARCA = '#0b3b3c';
export const COLOR_SUAVE = '#566769';
export const COLOR_LINEA = '#c6d2d3';
export const COLOR_VENCIDO = '#fdecea';

const ESTADO_TEXTO: Record<string, string> = {
  esperando_respuesta: 'Esperando respuesta',
  plan_por_aprobar_auditor: 'Plan por aprobar',
  plan_por_aprobar_jefatura: 'Plan: aprueba Jefatura',
  plan_devuelto: 'Plan devuelto',
  discrepancia: 'Discrepancia',
  riesgo_por_aprobar_gerencia: 'Riesgo por aprobar',
  en_curso: 'En curso',
  evidencia_por_validar_auditor: 'Evidencias por validar',
  evidencia_por_aprobar_jefatura: 'Evidencias: aprueba Jefatura',
  completado: 'Completado',
  riesgo_asumido: 'Riesgo asumido',
  desestimado: 'Desestimado',
};
const ALERTA_TEXTO: Record<string, string> = {
  sin_plan: 'Sin plan',
  en_plazo: 'En plazo',
  por_vencer: 'Por vencer',
  vencido: 'Vencido',
  cerrado: 'Cerrado',
};
const RIESGO_TEXTO: Record<string, string> = { alto: 'Alto', medio: 'Medio', bajo: 'Bajo' };

export const fecha = (texto: string | null): string =>
  texto === null ? '—' : texto.split('-').reverse().join('/');

function seccion(titulo: string): Content {
  return { text: titulo, style: 'seccion', margin: [0, 14, 0, 6] };
}

function lista(textos: readonly string[], vacio: string): Content {
  return textos.length === 0
    ? { text: vacio, italics: true, color: COLOR_SUAVE }
    : { ul: [...textos], margin: [0, 0, 0, 2], lineHeight: 1.2 };
}

/**
 * Reporte por informe en PDF (RF-81): A4, encabezado con la cooperativa y el informe, pie con la fecha de generación
 * y el número de página, y las secciones que responden a su finalidad —resumen ejecutivo, indicadores, desviaciones,
 * conclusiones y recomendaciones— antes de la tabla de detalle. Los gráficos del reporte en pantalla se resumen aquí
 * en tablas, que se leen igual impresas en blanco y negro.
 */
export async function reporteAPdf(reporte: RespuestaReporteInforme): Promise<Buffer> {
  const { indicadores } = reporte;
  const fechas = indicadores.cumplimientoDeFechas;
  const celdaIndicador = (etiqueta: string, valor: string): TableCell[] => [
    { text: etiqueta, color: COLOR_SUAVE },
    { text: valor, bold: true },
  ];
  const metrica: TableCell[][] = [
    celdaIndicador('Hallazgos', String(indicadores.total)),
    celdaIndicador(
      'Abiertos / cerrados',
      `${String(indicadores.abiertos)} / ${String(indicadores.cerrados)}`,
    ),
    celdaIndicador('Vencidos', String(indicadores.vencidos)),
    celdaIndicador('Por vencer', String(indicadores.porVencer)),
    celdaIndicador('Sin plan de acción', String(indicadores.sinPlan)),
    celdaIndicador(
      'Cumplimiento de fechas',
      fechas.valor === null
        ? '—'
        : `${String(fechas.valor)} % (${String(fechas.cumplen)} de ${String(fechas.exigibles)})${fechas.meta === null ? '' : ` · meta ${fechas.operador === '>=' ? '≥' : '≤'} ${String(fechas.meta)} %`}`,
    ),
    celdaIndicador('Reprogramados 2 o más veces', String(indicadores.reprogramadosDosOMas)),
    celdaIndicador(
      `En decisión interna ${String(reporte.umbralDias)} días o más`,
      String(indicadores.decisionesEstancadas),
    ),
  ];

  const encabezadoTabla = [
    'Código',
    'Hallazgo',
    'Riesgo',
    'Área',
    'Estado',
    'Fecha comp.',
    'Avance',
  ].map((texto): TableCell => ({
    text: texto,
    bold: true,
    color: '#ffffff',
    fillColor: COLOR_MARCA,
    fontSize: 8,
  }));
  const filasTabla: TableCell[][] = reporte.hallazgos.map((fila) => {
    const fondo = fila.alerta === 'vencido' ? COLOR_VENCIDO : undefined;
    const celda = (texto: string, extra: Record<string, unknown> = {}): TableCell => ({
      text: texto,
      fontSize: 8,
      ...(fondo ? { fillColor: fondo } : {}),
      ...extra,
    });
    return [
      celda(fila.codigo, { bold: true }),
      celda(fila.titulo),
      celda(RIESGO_TEXTO[fila.riesgo] ?? fila.riesgo),
      celda(fila.area),
      celda(
        `${ESTADO_TEXTO[fila.estado] ?? fila.estado}${fila.alerta === null ? '' : ` · ${ALERTA_TEXTO[fila.alerta] ?? fila.alerta}`}${fila.diasVencido === null ? '' : ` (${String(fila.diasVencido)} d)`}`,
      ),
      celda(fecha(fila.fechaCompromiso)),
      celda(`${String(fila.avance)} %`, { alignment: 'right' }),
    ];
  });

  const documento: TDocumentDefinitions = {
    pageSize: 'A4',
    pageMargins: [40, 64, 40, 54],
    defaultStyle: { font: 'Roboto', fontSize: 9.5, lineHeight: 1.15 },
    info: {
      title: `Reporte del informe ${reporte.informe.codigo}`,
      author: reporte.organizacion,
      subject: reporte.informe.asunto,
    },
    header: () => ({
      margin: [40, 24, 40, 0],
      columns: [
        { text: reporte.organizacion, bold: true, color: COLOR_MARCA },
        {
          text: `Reporte del informe ${reporte.informe.codigo}`,
          alignment: 'right',
          color: COLOR_SUAVE,
        },
      ],
    }),
    footer: (pagina, paginas) => ({
      margin: [40, 12, 40, 0],
      columns: [
        {
          text: `Generado el ${fecha(reporte.generadoEn.slice(0, 10))} por ${reporte.generadoPor} · Documento generado por SIGAUD`,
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
    styles: {
      titulo: { fontSize: 18, bold: true, color: COLOR_MARCA },
      seccion: { fontSize: 11.5, bold: true, color: COLOR_MARCA },
    },
    content: [
      { text: `Reporte de seguimiento · ${reporte.informe.codigo}`, style: 'titulo' },
      { text: reporte.informe.asunto, fontSize: 12, margin: [0, 2, 0, 8] },
      {
        table: {
          widths: ['auto', '*'],
          body: [
            [{ text: 'Objetivo', bold: true }, { text: reporte.objetivo }],
            [
              { text: 'Periodo analizado', bold: true },
              {
                text: `Del ${fecha(reporte.periodo.desde)} al ${fecha(reporte.periodo.hasta)}${reporte.periodo.dias === null ? '' : ` (${String(reporte.periodo.dias)} días desde la emisión)`}`,
              },
            ],
          ],
        },
        layout: 'noBorders',
      },
      seccion('Resumen ejecutivo'),
      lista(reporte.resumen, '—'),
      seccion('Indicadores'),
      {
        table: { widths: ['*', 'auto'], body: metrica },
        layout: { hLineColor: () => COLOR_LINEA, vLineWidth: () => 0, hLineWidth: () => 0.5 },
      },
      seccion('Concentración por área'),
      {
        table: {
          headerRows: 1,
          widths: ['*', 'auto', 'auto', 'auto'],
          body: [
            ['Área', 'Hallazgos', 'Abiertos', 'Vencidos'].map((texto): TableCell => ({
              text: texto,
              bold: true,
              fontSize: 8.5,
              color: COLOR_SUAVE,
            })),
            ...reporte.porArea.map((area): TableCell[] => [
              { text: area.nombre },
              { text: String(area.total), alignment: 'right' },
              { text: String(area.abiertos), alignment: 'right' },
              { text: String(area.vencidos), alignment: 'right', bold: area.vencidos > 0 },
            ]),
          ],
        },
        layout: { hLineColor: () => COLOR_LINEA, vLineWidth: () => 0, hLineWidth: () => 0.5 },
      },
      seccion('Conclusiones'),
      lista(reporte.conclusiones, 'Sin conclusiones.'),
      seccion('Recomendaciones'),
      lista(reporte.recomendaciones, 'Sin recomendaciones: ninguna regla del análisis se activó.'),
      seccion('Detalle de los hallazgos'),
      {
        table: {
          headerRows: 1,
          widths: [62, '*', 34, 70, 82, 46, 34],
          body: [encabezadoTabla, ...filasTabla],
        },
        layout: { hLineColor: () => COLOR_LINEA, vLineWidth: () => 0, hLineWidth: () => 0.5 },
      },
      {
        text: 'Las conclusiones y recomendaciones las producen reglas explícitas sobre las cifras de este informe; no son opinión.',
        italics: true,
        color: COLOR_SUAVE,
        fontSize: 8,
        margin: [0, 14, 0, 0],
      },
    ],
  };
  return generarPdf(documento);
}

/** Arma el PDF de una definición de documento de pdfmake. */
export async function generarPdf(documento: TDocumentDefinitions): Promise<Buffer> {
  const bytes = await pdfmake.createPdf(documento).getBuffer();
  return Buffer.from(bytes);
}
