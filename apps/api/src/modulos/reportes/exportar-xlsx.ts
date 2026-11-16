import ExcelJS, { type PaperSize } from 'exceljs';
import type { RespuestaReporteInforme } from '@sigaud/shared';

/** `PaperSize.A4` es un `const enum`, que con `isolatedModules` no se puede importar: se usa su valor. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment -- 9 es `PaperSize.A4`; el enum no se puede importar
export const PAPEL_A4 = 9 as PaperSize;

const COLOR_ENCABEZADO = 'FF0B3B3C';
const COLOR_TEXTO_ENCABEZADO = 'FFFFFFFF';
const COLOR_VENCIDO = 'FFFDECEA';

const ESTADO_TEXTO: Record<string, string> = {
  esperando_respuesta: 'Esperando respuesta',
  plan_por_aprobar_auditor: 'Plan por aprobar (auditor)',
  plan_por_aprobar_jefatura: 'Plan por aprobar (Jefatura)',
  plan_devuelto: 'Plan devuelto',
  discrepancia: 'Discrepancia',
  riesgo_por_aprobar_gerencia: 'Riesgo por aprobar (Gerencia)',
  en_curso: 'En curso',
  evidencia_por_validar_auditor: 'Evidencias por validar',
  evidencia_por_aprobar_jefatura: 'Evidencias por aprobar (Jefatura)',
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

/** Un texto que empiece como una fórmula se vuelve texto plano: Excel no debe ejecutar lo que venga de los datos. */
export function textoSeguro(valor: string): string {
  return /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
}

const dia = (texto: string | null): Date | string =>
  texto === null ? '' : new Date(`${texto}T00:00:00Z`);

/**
 * Reporte por informe en Excel (RF-81): una hoja de resumen con el análisis y una por tabla de datos, con
 * encabezado fijo, filtros y anchos legibles. Todo texto que viene de los datos pasa por `textoSeguro` para que una
 * celda no pueda ejecutar una fórmula (CSV/Excel injection).
 */
export async function reporteAExcel(reporte: RespuestaReporteInforme): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = reporte.organizacion;
  libro.created = new Date(reporte.generadoEn);
  libro.title = `Reporte del informe ${reporte.informe.codigo}`;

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
  resumen.columns = [{ width: 34 }, { width: 70 }];
  const titulo = resumen.addRow([`Reporte del informe ${reporte.informe.codigo}`]);
  titulo.font = { size: 16, bold: true, color: { argb: COLOR_ENCABEZADO } };
  resumen.addRow([textoSeguro(reporte.informe.asunto)]).font = { size: 12 };
  resumen.addRow([]);
  const datos: [string, string][] = [
    ['Organización', reporte.organizacion],
    ['Objetivo', reporte.objetivo],
    ['Informe emitido', reporte.informe.emitidoEn ?? '—'],
    ['Periodo analizado', `${reporte.periodo.desde ?? '—'} a ${reporte.periodo.hasta}`],
    ['Generado', `${reporte.generadoEn.slice(0, 16).replace('T', ' ')} por ${reporte.generadoPor}`],
  ];
  for (const [etiqueta, valor] of datos) {
    const fila = resumen.addRow([etiqueta, textoSeguro(valor)]);
    fila.getCell(1).font = { bold: true };
    fila.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  }
  resumen.addRow([]);

  const seccion = (nombre: string): void => {
    const fila = resumen.addRow([nombre]);
    fila.font = { bold: true, size: 12, color: { argb: COLOR_TEXTO_ENCABEZADO } };
    fila.getCell(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLOR_ENCABEZADO },
    };
    fila.getCell(2).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLOR_ENCABEZADO },
    };
  };
  const lista = (textos: readonly string[], vacio: string): void => {
    for (const texto of textos.length > 0 ? textos : [vacio]) {
      const fila = resumen.addRow([`• ${textoSeguro(texto)}`]);
      resumen.mergeCells(fila.number, 1, fila.number, 2);
      fila.getCell(1).alignment = { wrapText: true, vertical: 'top' };
      fila.height = Math.max(18, Math.ceil(texto.length / 95) * 16);
    }
    resumen.addRow([]);
  };

  seccion('Indicadores');
  const { indicadores } = reporte;
  const fechas = indicadores.cumplimientoDeFechas;
  const metrica: [string, string | number][] = [
    ['Hallazgos', indicadores.total],
    ['Abiertos', indicadores.abiertos],
    ['Cerrados', indicadores.cerrados],
    ['Vencidos', indicadores.vencidos],
    ['Por vencer', indicadores.porVencer],
    ['Sin plan de acción', indicadores.sinPlan],
    [
      'Avance promedio de los abiertos',
      indicadores.avancePromedio === null ? '—' : `${String(indicadores.avancePromedio)} %`,
    ],
    [
      'Cumplimiento de fechas',
      fechas.valor === null
        ? '—'
        : `${String(fechas.valor)} % (${String(fechas.cumplen)} de ${String(fechas.exigibles)})${fechas.meta === null ? '' : `, meta ${fechas.operador === '>=' ? '≥' : '≤'} ${String(fechas.meta)} %`}`,
    ],
    ['Reprogramados 2 o más veces', indicadores.reprogramadosDosOMas],
    [
      `En decisión interna ${String(reporte.umbralDias)} días o más`,
      indicadores.decisionesEstancadas,
    ],
  ];
  for (const [etiqueta, valor] of metrica) {
    const fila = resumen.addRow([etiqueta, valor]);
    fila.getCell(1).font = { bold: true };
    fila.getCell(2).alignment = { horizontal: 'left' };
  }
  resumen.addRow([]);
  seccion('Resumen ejecutivo');
  lista(reporte.resumen, '—');
  seccion('Conclusiones');
  lista(reporte.conclusiones, 'Sin conclusiones.');
  seccion('Recomendaciones');
  lista(reporte.recomendaciones, 'Sin recomendaciones: ninguna regla del análisis se activó.');

  const hallazgos = libro.addWorksheet('Hallazgos', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: PAPEL_A4,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  hallazgos.columns = [
    { header: 'Código', key: 'codigo', width: 16 },
    { header: 'Hallazgo', key: 'titulo', width: 52 },
    { header: 'Riesgo', key: 'riesgo', width: 10 },
    { header: 'Área', key: 'area', width: 26 },
    { header: 'Estado', key: 'estado', width: 30 },
    { header: 'Alerta', key: 'alerta', width: 12 },
    { header: 'Fecha compromiso', key: 'fecha', width: 18, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Avance %', key: 'avance', width: 11 },
    { header: 'Reprogramaciones', key: 'reprogramaciones', width: 17 },
    { header: 'Días de atraso', key: 'atraso', width: 14 },
    { header: 'Días en decisión', key: 'decision', width: 16 },
  ];
  for (const fila of reporte.hallazgos) {
    const agregada = hallazgos.addRow({
      codigo: textoSeguro(fila.codigo),
      titulo: textoSeguro(fila.titulo),
      riesgo: RIESGO_TEXTO[fila.riesgo] ?? fila.riesgo,
      area: textoSeguro(fila.area),
      estado: ESTADO_TEXTO[fila.estado] ?? fila.estado,
      alerta: fila.alerta === null ? '' : (ALERTA_TEXTO[fila.alerta] ?? fila.alerta),
      fecha: dia(fila.fechaCompromiso),
      avance: fila.avance,
      reprogramaciones: fila.reprogramaciones,
      atraso: fila.diasVencido ?? '',
      decision: fila.diasEnDecision ?? '',
    });
    agregada.getCell('titulo').alignment = { wrapText: true, vertical: 'top' };
    if (fila.alerta === 'vencido') {
      agregada.eachCell((celda) => {
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_VENCIDO } };
      });
    }
  }
  const encabezado = hallazgos.getRow(1);
  encabezado.font = { bold: true, color: { argb: COLOR_TEXTO_ENCABEZADO } };
  encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_ENCABEZADO } };
  encabezado.alignment = { vertical: 'middle', wrapText: true };
  encabezado.height = 24;
  hallazgos.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 11 } };

  const areas = libro.addWorksheet('Por área', { views: [{ state: 'frozen', ySplit: 1 }] });
  areas.columns = [
    { header: 'Área', key: 'nombre', width: 34 },
    { header: 'Hallazgos', key: 'total', width: 12 },
    { header: 'Abiertos', key: 'abiertos', width: 12 },
    { header: 'Vencidos', key: 'vencidos', width: 12 },
  ];
  for (const fila of reporte.porArea) {
    areas.addRow({ ...fila, nombre: textoSeguro(fila.nombre) });
  }
  const encabezadoAreas = areas.getRow(1);
  encabezadoAreas.font = { bold: true, color: { argb: COLOR_TEXTO_ENCABEZADO } };
  encabezadoAreas.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_ENCABEZADO } };

  const salida = await libro.xlsx.writeBuffer();
  return Buffer.from(salida);
}
