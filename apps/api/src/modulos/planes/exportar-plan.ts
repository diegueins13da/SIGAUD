import ExcelJS from 'exceljs';
import {
  describirMeses,
  nombreCortoDelMes,
  type RespuestaActividad,
  type RespuestaCapacidad,
  type RespuestaIndicador,
  type RespuestaUnidad,
} from '@sigaud/shared';
import type { DocumentoDeReporte } from '../reportes/documento.js';
import { PAPEL_A4, textoSeguro } from '../reportes/exportar-xlsx.js';

/**
 * Exportación del PAAR (RF-22): el libro de Excel con la misma estructura de hojas que el archivo de ejemplo (así lo
 * que se exporta se puede volver a importar, RF-14) y el resumen ejecutivo para el órgano aprobador.
 * Son funciones puras sobre `DatosExportacionPlan`: reciben los datos ya consultados y no tocan la base de datos.
 */

export interface DatosExportacionPlan {
  readonly organizacion: string;
  readonly organoAprobador: string;
  readonly anio: number;
  readonly estado: string;
  readonly numeroActa: string | null;
  readonly generadoEn: string;
  readonly generadoPor: string;
  readonly contexto: readonly { etiqueta: string; valor: string }[];
  readonly objetivos: readonly string[];
  readonly brechas: readonly string[];
  readonly unidades: readonly RespuestaUnidad[];
  /** Solo las actividades vigentes del plan (sin las altas pendientes de aprobación). */
  readonly actividades: readonly RespuestaActividad[];
  readonly capacidad: RespuestaCapacidad;
  readonly indicadores: readonly RespuestaIndicador[];
}

const ESTADO_TEXTO: Readonly<Record<string, string>> = {
  borrador: 'Borrador',
  aprobado: 'Aprobado',
  enviado: 'Enviado al ente de control',
};

const DESTINO_TEXTO: Readonly<Record<string, string>> = {
  basada_en_riesgo: 'Auditorías basadas en riesgo',
  normativa: 'Actividades normativas',
  continua: 'Actividades continuas',
  solicitud_direccion: 'Solicitudes de la dirección',
  seguimiento: 'Seguimiento de recomendaciones',
  informes: 'Informes a consejos, Auditoría y Gerencia',
};

/** Títulos de las tablas de la hoja «Trabajos»: la importación reconoce el tipo por estas palabras. */
export const TITULOS_TABLAS_TRABAJOS = {
  basada_en_riesgo: 'Auditorías basadas en riesgo',
  normativa: 'Actividades normativas',
  continua: 'Actividades continuas',
  solicitud_direccion: 'Solicitudes de la dirección',
} as const;

const COLOR_TITULO = 'FF0B3B3C';
const COLOR_ENCABEZADO = 'FF0B3B3C';
const COLOR_TEXTO_ENCABEZADO = 'FFFFFFFF';
const COLOR_MES = 'FF0E7C7B';

const porcentaje = (valor: number): string => `${String(Math.round(valor * 1000) / 10)} %`;
const horas = (valor: number): string => `${valor.toLocaleString('es-EC')} h`;

function titulo(hoja: ExcelJS.Worksheet, texto: string, subtitulo: string): void {
  hoja.getCell('A1').value = textoSeguro(texto);
  hoja.getCell('A1').font = { bold: true, size: 14, color: { argb: COLOR_TITULO } };
  hoja.getCell('A2').value = textoSeguro(subtitulo);
  hoja.getCell('A2').font = { italic: true, color: { argb: 'FF566769' } };
}

function encabezado(fila: ExcelJS.Row): void {
  fila.font = { bold: true, color: { argb: COLOR_TEXTO_ENCABEZADO } };
  fila.alignment = { vertical: 'middle', wrapText: true };
  fila.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_ENCABEZADO } };
  });
}

function hojaNueva(libro: ExcelJS.Workbook, nombre: string, ancho: number[]): ExcelJS.Worksheet {
  const hoja = libro.addWorksheet(nombre, {
    views: [{ showGridLines: false }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: PAPEL_A4,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  hoja.columns = ancho.map((width) => ({ width }));
  return hoja;
}

const nivelDe = (unidad: RespuestaUnidad): string => unidad.nivel?.nombre ?? '';

/** Unidades de mayor a menor puntaje; a igualdad, por código. */
export function unidadesPorPrioridad(unidades: readonly RespuestaUnidad[]): RespuestaUnidad[] {
  return [...unidades].sort(
    (a, b) => b.puntaje - a.puntaje || a.codigo.localeCompare(b.codigo, 'es'),
  );
}

/** El libro de Excel del PAAR, con las hojas del archivo de ejemplo. */
export async function planAExcel(datos: DatosExportacionPlan): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = datos.organizacion;
  libro.created = new Date(datos.generadoEn);
  libro.title = `PAAR ${String(datos.anio)}`;
  const integrantes = datos.capacidad.integrantes;

  // ───── Portada ─────
  const portada = hojaNueva(libro, 'Portada', [28, 90]);
  titulo(
    portada,
    `PAAR ${String(datos.anio)} – ${datos.organizacion}`,
    'Plan Anual de Auditoría basado en Riesgos',
  );
  portada.addRow([]);
  encabezado(portada.addRow(['Aspecto', 'Situación']));
  portada.addRow(['Estado', ESTADO_TEXTO[datos.estado] ?? datos.estado]);
  if (datos.numeroActa) portada.addRow(['Acta de aprobación', textoSeguro(datos.numeroActa)]);
  for (const par of datos.contexto) {
    portada.addRow([textoSeguro(par.etiqueta), textoSeguro(par.valor)]);
  }
  portada.addRow([]);
  portada.addRow(['Objetivos']).font = { bold: true };
  datos.objetivos.forEach((objetivo, indice) => {
    portada.addRow([`${String(indice + 1)}.`, textoSeguro(objetivo)]);
  });
  portada.eachRow((fila) => {
    fila.getCell(2).alignment = { wrapText: true, vertical: 'top' };
  });

  // ───── Matriz de riesgos ─────
  const matriz = hojaNueva(libro, 'Matriz riesgos', [10, 9, 36, 26, 28, 12, 14, 8, 11, 16, 11, 60]);
  titulo(matriz, 'Universo auditable y matriz de riesgos', 'Riesgo = Impacto × Probabilidad.');
  matriz.addRow([]);
  encabezado(
    matriz.addRow([
      'Prioridad',
      'Código',
      'Unidad auditable',
      'Dueño del proceso',
      'Normativa',
      'Impacto (I)',
      'Probabilidad (P)',
      'I×P',
      'Nivel',
      'Última auditoría',
      'Normativo',
      'Justificación',
    ]),
  );
  unidadesPorPrioridad(datos.unidades).forEach((unidad, indice) => {
    matriz.addRow([
      indice + 1,
      textoSeguro(unidad.codigo),
      textoSeguro(unidad.nombre),
      textoSeguro(unidad.duenoProceso),
      textoSeguro(unidad.normativa),
      unidad.impacto,
      unidad.probabilidad,
      unidad.puntaje,
      nivelDe(unidad),
      textoSeguro(unidad.ultimaAuditoria ?? 'Nunca'),
      unidad.esNormativa ? 'Sí' : 'No',
      textoSeguro(unidad.justificacion),
    ]);
  });

  // ───── Trabajos ─────
  const trabajos = hojaNueva(libro, 'Trabajos', [
    9,
    38,
    44,
    34,
    24,
    ...integrantes.map(() => 9),
    10,
  ]);
  titulo(
    trabajos,
    'Trabajos planificados',
    integrantes.map((i) => `${i.codigo} = ${i.nombre}`).join(' · '),
  );
  trabajos.addRow([]);
  const tablaDeTrabajos = (
    clave: keyof typeof TITULOS_TABLAS_TRABAJOS,
    nombreColumna: string,
    extra: readonly string[] = [],
  ): void => {
    const filas = datos.actividades.filter((actividad) => actividad.tipo === clave);
    if (filas.length === 0 && clave !== 'basada_en_riesgo' && clave !== 'normativa') return;
    trabajos.addRow([]);
    trabajos.addRow([textoSeguro(TITULOS_TABLAS_TRABAJOS[clave])]).font = { bold: true, size: 12 };
    encabezado(
      trabajos.addRow([
        'Código',
        nombreColumna,
        'Objetivo',
        extra.length > 0 ? extra.join(' / ') : 'Alcance principal',
        'Periodo',
        ...integrantes.map((integrante) => `${integrante.codigo} (h)`),
        'Total (h)',
      ]),
    );
    for (const actividad of filas) {
      const porIntegrante = integrantes.map(
        (integrante) =>
          actividad.horas.find((registro) => registro.integranteId === integrante.id)?.horas ?? 0,
      );
      trabajos.addRow([
        textoSeguro(actividad.codigoUnidad ?? '—'),
        textoSeguro(actividad.nombre),
        textoSeguro(actividad.objetivo),
        clave === 'solicitud_direccion'
          ? textoSeguro(
              `${actividad.solicitadaPor ?? ''}${actividad.fechaSolicitud ? ` (${actividad.fechaSolicitud})` : ''}`,
            )
          : '',
        textoSeguro(actividad.textoPeriodo ?? describirMeses(actividad.meses)),
        ...porIntegrante,
        porIntegrante.reduce((suma, valor) => suma + valor, 0),
      ]);
    }
    const totales = integrantes.map((integrante) =>
      filas.reduce(
        (suma, actividad) =>
          suma + (actividad.horas.find((r) => r.integranteId === integrante.id)?.horas ?? 0),
        0,
      ),
    );
    const total = trabajos.addRow([
      '',
      `Total ${TITULOS_TABLAS_TRABAJOS[clave].toLowerCase()}`,
      '',
      '',
      '',
      ...totales,
      totales.reduce((suma, valor) => suma + valor, 0),
    ]);
    total.font = { bold: true };
  };
  tablaDeTrabajos('basada_en_riesgo', 'Trabajo');
  tablaDeTrabajos('normativa', 'Actividad');
  tablaDeTrabajos('continua', 'Actividad');
  tablaDeTrabajos('solicitud_direccion', 'Solicitud', ['Solicitada por']);

  // ───── Cronograma ─────
  const cronograma = hojaNueva(libro, 'Cronograma', [
    44,
    12,
    ...Array.from({ length: 12 }, () => 5),
  ]);
  titulo(
    cronograma,
    `Cronograma anual ${String(datos.anio)}`,
    'Un 1 marca el mes en que se trabaja.',
  );
  cronograma.addRow([]);
  encabezado(
    cronograma.addRow([
      'Trabajo',
      'Nivel',
      ...Array.from({ length: 12 }, (_, i) => {
        const nombre = nombreCortoDelMes(i + 1);
        return nombre.charAt(0).toUpperCase() + nombre.slice(1);
      }),
    ]),
  );
  const unidadPorCodigo = new Map(datos.unidades.map((unidad) => [unidad.codigo, unidad]));
  const ordenTipo = ['basada_en_riesgo', 'normativa', 'continua', 'solicitud_direccion'];
  const NIVEL_POR_TIPO: Readonly<Record<string, string>> = {
    normativa: 'Normativo',
    continua: 'Continuo',
    solicitud_direccion: 'Solicitud',
  };
  const porTipo = [...datos.actividades].sort(
    (a, b) =>
      ordenTipo.indexOf(a.tipo) - ordenTipo.indexOf(b.tipo) ||
      a.codigo.localeCompare(b.codigo, 'es'),
  );
  for (const actividad of porTipo) {
    const unidad = actividad.codigoUnidad ? unidadPorCodigo.get(actividad.codigoUnidad) : undefined;
    const fila = cronograma.addRow([
      textoSeguro(`${actividad.codigoUnidad ?? actividad.codigo} ${actividad.nombre}`),
      actividad.tipo === 'basada_en_riesgo'
        ? unidad
          ? nivelDe(unidad)
          : ''
        : (NIVEL_POR_TIPO[actividad.tipo] ?? ''),
      ...Array.from({ length: 12 }, (_, i) => (actividad.meses.includes(i + 1) ? 1 : null)),
    ]);
    actividad.meses.forEach((mes) => {
      fila.getCell(mes + 2).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLOR_MES },
      };
      fila.getCell(mes + 2).font = { bold: true, color: { argb: COLOR_TEXTO_ENCABEZADO } };
      fila.getCell(mes + 2).alignment = { horizontal: 'center' };
    });
  }

  // ───── Recursos ─────
  const recursos = hojaNueva(libro, 'Recursos', [44, 14, 18]);
  titulo(
    recursos,
    'Capacidad y distribución de horas',
    'Supuestos del plan y uso de las horas disponibles.',
  );
  recursos.addRow([]);
  const s = datos.capacidad.supuestos;
  recursos.addRow(['Auditores (personas)', s.personas]);
  recursos.addRow(['Días laborables al año', s.diasLaborables]);
  recursos.addRow(['Horas por día', s.horasPorDia]);
  recursos.addRow(['Capacitación por persona (h)', s.horasCapacitacion]);
  const filaAdministracion = recursos.addRow([
    '% administración y reuniones',
    s.porcentajeAdministracion / 100,
  ]);
  const filaReserva = recursos.addRow(['% reserva para imprevistos', s.porcentajeReserva / 100]);
  filaAdministracion.getCell(2).numFmt = '0%';
  filaReserva.getCell(2).numFmt = '0%';
  recursos.addRow([]);
  recursos.addRow(['Cálculo']).font = { bold: true };
  const c = datos.capacidad.calculada;
  recursos.addRow(['Capacidad bruta', c.bruta]);
  recursos.addRow(['(−) Capacitación', -c.capacitacion]);
  recursos.addRow(['(−) Administración y reuniones', -c.administracion]);
  recursos.addRow(['(−) Reserva para imprevistos', -c.reserva]);
  recursos.addRow(['Horas disponibles', c.disponibles]).font = { bold: true };
  recursos.addRow([]);
  recursos.addRow(['Uso de las horas']).font = { bold: true };
  encabezado(recursos.addRow(['Destino', 'Horas', '% del disponible']));
  for (const uso of datos.capacidad.uso) {
    const fila = recursos.addRow([
      DESTINO_TEXTO[uso.destino] ?? uso.destino,
      uso.horas,
      uso.fraccionDisponible,
    ]);
    fila.getCell(3).numFmt = '0.0%';
  }
  recursos.addRow(['Total asignado', datos.capacidad.totalAsignado]).font = { bold: true };
  recursos.addRow(['Diferencia vs disponibles', datos.capacidad.diferenciaConDisponibles]);
  recursos.addRow([]);
  recursos.addRow(['Brechas y riesgo aceptado']).font = { bold: true };
  for (const brecha of datos.brechas) recursos.addRow([`• ${textoSeguro(brecha)}`]);

  // ───── Carga por persona ─────
  const carga = hojaNueva(libro, 'Carga por persona', [34, 15, 15, 15, 15, 12, 14, 12]);
  titulo(
    carga,
    'Carga de horas por persona',
    'Auditorías y normativo salen de los trabajos; seguimiento e informes se registran por persona.',
  );
  carga.addRow([]);
  encabezado(
    carga.addRow([
      'Persona',
      'Auditorías (h)',
      'Normativo (h)',
      'Seguimiento (h)',
      'Informes (h)',
      'Total (h)',
      'Capacidad (h)',
      'Diferencia',
    ]),
  );
  for (const integrante of integrantes) {
    carga.addRow([
      textoSeguro(`${integrante.nombre} (${integrante.codigo})`),
      integrante.porDestino.basada_en_riesgo,
      integrante.porDestino.normativa +
        integrante.porDestino.continua +
        integrante.porDestino.solicitud_direccion,
      integrante.horasSeguimiento,
      integrante.horasInformes,
      integrante.total,
      integrante.capacidad,
      integrante.diferencia,
    ]);
  }

  // ───── Indicadores ─────
  const indicadores = hojaNueva(libro, 'Indicadores', [52, 10, 14, 14, 22]);
  titulo(
    indicadores,
    'Indicadores de seguimiento',
    'Se reportan cada trimestre al órgano aprobador.',
  );
  indicadores.addRow([]);
  encabezado(
    indicadores.addRow(['Indicador', 'Criterio', `Meta ${String(datos.anio)}`, 'Real', 'Estado']),
  );
  for (const indicador of datos.indicadores) {
    const fila = indicadores.addRow([
      textoSeguro(indicador.nombre),
      indicador.operador === '>=' ? '≥' : '≤',
      indicador.meta,
      indicador.valor,
      indicador.cumple === null ? 'Pendiente' : indicador.cumple ? 'Cumple' : 'No cumple',
    ]);
    fila.getCell(3).numFmt = '0%';
    fila.getCell(4).numFmt = '0%';
  }

  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** El resumen ejecutivo para el órgano aprobador (RF-22): lo esencial del plan en pocas páginas. */
export function planADocumento(datos: DatosExportacionPlan): DocumentoDeReporte {
  const disponibles = datos.capacidad.calculada.disponibles;
  const trabajos = datos.actividades;
  const conTrabajo = new Set(
    datos.actividades.map((actividad) => actividad.codigoUnidad).filter(Boolean),
  );
  const priorizadas = unidadesPorPrioridad(datos.unidades);
  const nombreDestino = (clave: string): string => DESTINO_TEXTO[clave] ?? clave;

  return {
    archivo: `PAAR-${String(datos.anio)}-resumen`,
    titulo: `PAAR ${String(datos.anio)}: resumen ejecutivo`,
    subtitulo: `Para el ${datos.organoAprobador}`,
    organizacion: datos.organizacion,
    generadoEn: datos.generadoEn,
    generadoPor: datos.generadoPor,
    horizontal: false,
    secciones: [
      {
        titulo: 'El plan en una mirada',
        pares: [
          ['Estado', ESTADO_TEXTO[datos.estado] ?? datos.estado],
          ...(datos.numeroActa
            ? ([['Acta de aprobación', datos.numeroActa]] as [string, string][])
            : []),
          ['Unidades auditables', String(datos.unidades.length)],
          ['Trabajos planificados', String(trabajos.length)],
          ['Horas disponibles', horas(disponibles)],
          ['Horas asignadas', horas(datos.capacidad.totalAsignado)],
          ['Diferencia', horas(datos.capacidad.diferenciaConDisponibles)],
        ],
      },
      { titulo: 'Objetivos', lista: [...datos.objetivos], vacio: 'El plan no registra objetivos.' },
      {
        titulo: 'Prioridades de riesgo',
        tabla: {
          encabezado: ['Prioridad', 'Unidad', 'I×P', 'Nivel', 'Trabajo en el año'],
          filas: priorizadas.map((unidad, indice) => [
            String(indice + 1),
            `${unidad.codigo} ${unidad.nombre}`,
            String(unidad.puntaje),
            nivelDe(unidad) || '—',
            conTrabajo.has(unidad.codigo) ? 'Sí' : unidad.justificacionSinTrabajo || 'Sin trabajo',
          ]),
          anchos: [44, '*', 30, 50, 130],
          numericas: [0, 2],
        },
        vacio: 'La matriz de riesgos no tiene unidades.',
      },
      {
        titulo: 'Trabajos del año',
        tabla: {
          encabezado: ['Código', 'Trabajo', 'Periodo', 'Horas'],
          filas: datos.actividades.map((actividad) => [
            actividad.codigoUnidad ?? actividad.codigo,
            actividad.nombre,
            actividad.textoPeriodo ?? describirMeses(actividad.meses),
            String(actividad.totalHoras),
          ]),
          anchos: [44, '*', 110, 40],
          numericas: [3],
        },
        vacio: 'El plan no tiene trabajos.',
      },
      {
        titulo: 'Recursos',
        pares: datos.capacidad.uso.map((uso) => [
          nombreDestino(uso.destino),
          `${horas(uso.horas)} (${porcentaje(uso.fraccionDisponible)} del disponible)`,
        ]),
      },
      {
        titulo: 'Indicadores y metas',
        tabla: {
          encabezado: ['Indicador', 'Meta', 'Real'],
          filas: datos.indicadores.map((indicador) => [
            indicador.nombre,
            `${indicador.operador === '>=' ? '≥' : '≤'} ${porcentaje(indicador.meta)}`,
            indicador.valor === null ? 'Pendiente' : porcentaje(indicador.valor),
          ]),
          anchos: ['*', 70, 70],
          numericas: [1, 2],
        },
      },
      {
        titulo: 'Brechas y riesgo aceptado',
        lista: [...datos.brechas],
        vacio: 'No se registraron brechas.',
      },
    ],
    nota: 'Resumen generado desde el PAAR vigente en SIGAUD. El detalle completo está en el libro de Excel del plan.',
  };
}
