import type { RespuestaReporteInforme } from '@sigaud/shared';
import { celda, escribirLibro, type EstiloCelda, type HojaDeLibro } from './libro-excel.js';

const COLOR_ENCABEZADO = '#0B3B3C';
const COLOR_TEXTO_ENCABEZADO = '#FFFFFF';
const COLOR_VENCIDO = '#FDECEA';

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

/** Una fecha sin valor queda como celda vacía: el formato de fecha solo se aplica a fechas y números. */
const dia = (texto: string | null): Date | null =>
  texto === null ? null : new Date(`${texto}T00:00:00Z`);

/**
 * Reporte por informe en Excel (RF-81): una hoja de resumen con el análisis y una por tabla de datos, con
 * encabezado fijo, filtros y anchos legibles. Todo texto que viene de los datos pasa por `textoSeguro` para que una
 * celda no pueda ejecutar una fórmula (CSV/Excel injection).
 */
export async function reporteAExcel(reporte: RespuestaReporteInforme): Promise<Buffer> {
  const resumen: HojaDeLibro['data'] = [];
  const estiloEncabezado: EstiloCelda = {
    fontWeight: 'bold',
    textColor: COLOR_TEXTO_ENCABEZADO,
    backgroundColor: COLOR_ENCABEZADO,
    alignVertical: 'center',
    wrap: true,
  };

  resumen.push([
    celda(`Reporte del informe ${reporte.informe.codigo}`, {
      fontSize: 16,
      fontWeight: 'bold',
      textColor: COLOR_ENCABEZADO,
    }),
  ]);
  resumen.push([celda(textoSeguro(reporte.informe.asunto), { fontSize: 12 })]);
  resumen.push([]);
  const datos: [string, string][] = [
    ['Organización', reporte.organizacion],
    ['Objetivo', reporte.objetivo],
    ['Informe emitido', reporte.informe.emitidoEn ?? '—'],
    ['Periodo analizado', `${reporte.periodo.desde ?? '—'} a ${reporte.periodo.hasta}`],
    ['Generado', `${reporte.generadoEn.slice(0, 16).replace('T', ' ')} por ${reporte.generadoPor}`],
  ];
  for (const [etiqueta, valor] of datos) {
    resumen.push([
      celda(etiqueta, { fontWeight: 'bold' }),
      celda(textoSeguro(valor), { wrap: true, alignVertical: 'top' }),
    ]);
  }
  resumen.push([]);

  const seccion = (nombre: string): void => {
    resumen.push([
      celda(nombre, { ...estiloEncabezado, fontSize: 12 }),
      celda('', { backgroundColor: COLOR_ENCABEZADO }),
    ]);
  };
  const lista = (textos: readonly string[], vacio: string): void => {
    for (const texto of textos.length > 0 ? textos : [vacio]) {
      resumen.push([
        celda(`• ${textoSeguro(texto)}`, {
          columnSpan: 2,
          wrap: true,
          alignVertical: 'top',
          height: Math.max(18, Math.ceil(texto.length / 95) * 16),
        }),
      ]);
    }
    resumen.push([]);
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
    resumen.push([celda(etiqueta, { fontWeight: 'bold' }), celda(valor, { align: 'left' })]);
  }
  resumen.push([]);
  seccion('Resumen ejecutivo');
  lista(reporte.resumen, '—');
  seccion('Conclusiones');
  lista(reporte.conclusiones, 'Sin conclusiones.');
  seccion('Recomendaciones');
  lista(reporte.recomendaciones, 'Sin recomendaciones: ninguna regla del análisis se activó.');

  const encabezadoHallazgos = [
    'Código',
    'Hallazgo',
    'Riesgo',
    'Área',
    'Estado',
    'Alerta',
    'Fecha compromiso',
    'Avance %',
    'Reprogramaciones',
    'Días de atraso',
    'Días en decisión',
  ];
  const filasHallazgos: HojaDeLibro['data'] = [
    encabezadoHallazgos.map((texto) => celda(texto, { ...estiloEncabezado, height: 24 })),
  ];
  for (const fila of reporte.hallazgos) {
    const vencido = fila.alerta === 'vencido';
    const fondo = vencido ? { backgroundColor: COLOR_VENCIDO } : {};
    filasHallazgos.push([
      celda(textoSeguro(fila.codigo), fondo),
      celda(textoSeguro(fila.titulo), { wrap: true, alignVertical: 'top', ...fondo }),
      celda(RIESGO_TEXTO[fila.riesgo] ?? fila.riesgo, fondo),
      celda(textoSeguro(fila.area), fondo),
      celda(ESTADO_TEXTO[fila.estado] ?? fila.estado, fondo),
      celda(fila.alerta === null ? '' : (ALERTA_TEXTO[fila.alerta] ?? fila.alerta), fondo),
      celda(dia(fila.fechaCompromiso), { format: 'dd/mm/yyyy', ...fondo }),
      celda(fila.avance, fondo),
      celda(fila.reprogramaciones, fondo),
      celda(fila.diasVencido ?? '', fondo),
      celda(fila.diasEnDecision ?? '', fondo),
    ]);
  }

  const filasAreas: HojaDeLibro['data'] = [
    ['Área', 'Hallazgos', 'Abiertos', 'Vencidos'].map((texto) => celda(texto, estiloEncabezado)),
    ...reporte.porArea.map((fila) => [
      celda(textoSeguro(fila.nombre)),
      celda(fila.total),
      celda(fila.abiertos),
      celda(fila.vencidos),
    ]),
  ];

  const hojas: HojaDeLibro[] = [
    {
      sheet: 'Resumen',
      data: resumen,
      columns: [{ width: 34 }, { width: 70 }],
      showGridLines: false,
      orientation: 'landscape',
    },
    {
      sheet: 'Hallazgos',
      data: filasHallazgos,
      columns: [16, 52, 10, 26, 30, 12, 18, 11, 17, 14, 16].map((width) => ({ width })),
      stickyRowsCount: 1,
      autoFilter: { row: 1, columns: [1, 11] },
      orientation: 'landscape',
    },
    {
      sheet: 'Por área',
      data: filasAreas,
      columns: [34, 12, 12, 12].map((width) => ({ width })),
      stickyRowsCount: 1,
    },
  ];

  return escribirLibro(hojas, {
    creator: reporte.organizacion,
    created: new Date(reporte.generadoEn),
    title: `Reporte del informe ${reporte.informe.codigo}`,
  });
}
