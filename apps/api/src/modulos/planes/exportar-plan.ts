import type { Row } from 'write-excel-file/node';
import {
  describirMeses,
  nombreCortoDelMes,
  type RespuestaActividad,
  type RespuestaCapacidad,
  type RespuestaIndicador,
  type RespuestaUnidad,
} from '@sigaud/shared';
import type { DocumentoDeReporte } from '../reportes/documento.js';
import { textoSeguro } from '../reportes/exportar-xlsx.js';
import {
  celda,
  escribirLibro,
  type EstiloCelda,
  type HojaDeLibro,
} from '../reportes/libro-excel.js';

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

const COLOR_TITULO = '#0B3B3C';
const COLOR_SUBTITULO = '#566769';
const COLOR_ENCABEZADO = '#0B3B3C';
const COLOR_TEXTO_ENCABEZADO = '#FFFFFF';
const COLOR_MES = '#0E7C7B';

const porcentaje = (valor: number): string => `${String(Math.round(valor * 1000) / 10)} %`;
const horas = (valor: number): string => `${valor.toLocaleString('es-EC')} h`;

const ESTILO_ENCABEZADO: EstiloCelda = {
  fontWeight: 'bold',
  textColor: COLOR_TEXTO_ENCABEZADO,
  backgroundColor: COLOR_ENCABEZADO,
  alignVertical: 'center',
  wrap: true,
};

/** Título y subtítulo de la hoja, como sus dos primeras filas. */
function filasDeTitulo(texto: string, subtitulo: string): Row[] {
  return [
    [celda(textoSeguro(texto), { fontSize: 14, fontWeight: 'bold', textColor: COLOR_TITULO })],
    [celda(textoSeguro(subtitulo), { fontStyle: 'italic', textColor: COLOR_SUBTITULO })],
  ];
}

const encabezado = (textos: readonly string[]): Row =>
  textos.map((texto) => celda(texto, ESTILO_ENCABEZADO));

/** Fila completa en negrita: totales y subtotales. */
const negrita = (valores: readonly (string | number)[]): Row =>
  valores.map((valor) => celda(valor, { fontWeight: 'bold' }));

/** Par etiqueta y valor de la portada, con el valor ajustado al texto. */
const par = (etiqueta: string, valor: string): Row => [
  celda(etiqueta),
  celda(valor, { wrap: true, alignVertical: 'top' }),
];

function hojaDelPlan(nombre: string, ancho: readonly number[], data: Row[]): HojaDeLibro {
  return {
    sheet: nombre,
    data,
    columns: ancho.map((width) => ({ width })),
    showGridLines: false,
    orientation: 'landscape',
  };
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
  const integrantes = datos.capacidad.integrantes;

  // ───── Portada ─────
  const portada: Row[] = [
    ...filasDeTitulo(
      `PAAR ${String(datos.anio)} – ${datos.organizacion}`,
      'Plan Anual de Auditoría basado en Riesgos',
    ),
    [],
    encabezado(['Aspecto', 'Situación']),
    par('Estado', ESTADO_TEXTO[datos.estado] ?? datos.estado),
  ];
  if (datos.numeroActa) portada.push(par('Acta de aprobación', textoSeguro(datos.numeroActa)));
  for (const fila of datos.contexto) {
    portada.push(par(textoSeguro(fila.etiqueta), textoSeguro(fila.valor)));
  }
  portada.push([], [celda('Objetivos', { fontWeight: 'bold' })]);
  datos.objetivos.forEach((objetivo, indice) => {
    portada.push([
      celda(`${String(indice + 1)}.`),
      celda(textoSeguro(objetivo), { wrap: true, alignVertical: 'top' }),
    ]);
  });

  // ───── Matriz de riesgos ─────
  const matriz: Row[] = [
    ...filasDeTitulo('Universo auditable y matriz de riesgos', 'Riesgo = Impacto × Probabilidad.'),
    [],
    encabezado([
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
  ];
  unidadesPorPrioridad(datos.unidades).forEach((unidad, indice) => {
    matriz.push([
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
  const trabajos: Row[] = [
    ...filasDeTitulo(
      'Trabajos planificados',
      integrantes.map((i) => `${i.codigo} = ${i.nombre}`).join(' · '),
    ),
    [],
  ];
  const tablaDeTrabajos = (
    clave: keyof typeof TITULOS_TABLAS_TRABAJOS,
    nombreColumna: string,
    extra: readonly string[] = [],
  ): void => {
    const filas = datos.actividades.filter((actividad) => actividad.tipo === clave);
    if (filas.length === 0 && clave !== 'basada_en_riesgo' && clave !== 'normativa') return;
    trabajos.push(
      [],
      [celda(textoSeguro(TITULOS_TABLAS_TRABAJOS[clave]), { fontWeight: 'bold', fontSize: 12 })],
    );
    trabajos.push(
      encabezado([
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
      trabajos.push([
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
    trabajos.push(
      negrita([
        '',
        `Total ${TITULOS_TABLAS_TRABAJOS[clave].toLowerCase()}`,
        '',
        '',
        '',
        ...totales,
        totales.reduce((suma, valor) => suma + valor, 0),
      ]),
    );
  };
  tablaDeTrabajos('basada_en_riesgo', 'Trabajo');
  tablaDeTrabajos('normativa', 'Actividad');
  tablaDeTrabajos('continua', 'Actividad');
  tablaDeTrabajos('solicitud_direccion', 'Solicitud', ['Solicitada por']);

  // ───── Cronograma ─────
  const cronograma: Row[] = [
    ...filasDeTitulo(
      `Cronograma anual ${String(datos.anio)}`,
      'Un 1 marca el mes en que se trabaja.',
    ),
    [],
    encabezado([
      'Trabajo',
      'Nivel',
      ...Array.from({ length: 12 }, (_, i) => {
        const nombre = nombreCortoDelMes(i + 1);
        return nombre.charAt(0).toUpperCase() + nombre.slice(1);
      }),
    ]),
  ];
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
    cronograma.push([
      textoSeguro(`${actividad.codigoUnidad ?? actividad.codigo} ${actividad.nombre}`),
      actividad.tipo === 'basada_en_riesgo'
        ? unidad
          ? nivelDe(unidad)
          : ''
        : (NIVEL_POR_TIPO[actividad.tipo] ?? ''),
      ...Array.from({ length: 12 }, (_, i) =>
        actividad.meses.includes(i + 1)
          ? celda(1, {
              backgroundColor: COLOR_MES,
              textColor: COLOR_TEXTO_ENCABEZADO,
              fontWeight: 'bold',
              align: 'center',
            })
          : null,
      ),
    ]);
  }

  // ───── Recursos ─────
  const recursos: Row[] = [
    ...filasDeTitulo(
      'Capacidad y distribución de horas',
      'Supuestos del plan y uso de las horas disponibles.',
    ),
    [],
  ];
  const s = datos.capacidad.supuestos;
  recursos.push(
    ['Auditores (personas)', s.personas],
    ['Días laborables al año', s.diasLaborables],
    ['Horas por día', s.horasPorDia],
    ['Capacitación por persona (h)', s.horasCapacitacion],
    ['% administración y reuniones', celda(s.porcentajeAdministracion / 100, { format: '0%' })],
    ['% reserva para imprevistos', celda(s.porcentajeReserva / 100, { format: '0%' })],
    [],
    [celda('Cálculo', { fontWeight: 'bold' })],
  );
  const c = datos.capacidad.calculada;
  recursos.push(
    ['Capacidad bruta', c.bruta],
    ['(−) Capacitación', -c.capacitacion],
    ['(−) Administración y reuniones', -c.administracion],
    ['(−) Reserva para imprevistos', -c.reserva],
    negrita(['Horas disponibles', c.disponibles]),
    [],
    [celda('Uso de las horas', { fontWeight: 'bold' })],
    encabezado(['Destino', 'Horas', '% del disponible']),
  );
  for (const uso of datos.capacidad.uso) {
    recursos.push([
      DESTINO_TEXTO[uso.destino] ?? uso.destino,
      uso.horas,
      celda(uso.fraccionDisponible, { format: '0.0%' }),
    ]);
  }
  recursos.push(
    negrita(['Total asignado', datos.capacidad.totalAsignado]),
    ['Diferencia vs disponibles', datos.capacidad.diferenciaConDisponibles],
    [],
    [celda('Brechas y riesgo aceptado', { fontWeight: 'bold' })],
  );
  for (const brecha of datos.brechas) recursos.push([`• ${textoSeguro(brecha)}`]);

  // ───── Carga por persona ─────
  const carga: Row[] = [
    ...filasDeTitulo(
      'Carga de horas por persona',
      'Auditorías y normativo salen de los trabajos; seguimiento e informes se registran por persona.',
    ),
    [],
    encabezado([
      'Persona',
      'Auditorías (h)',
      'Normativo (h)',
      'Seguimiento (h)',
      'Informes (h)',
      'Total (h)',
      'Capacidad (h)',
      'Diferencia',
    ]),
  ];
  for (const integrante of integrantes) {
    carga.push([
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
  const indicadores: Row[] = [
    ...filasDeTitulo(
      'Indicadores de seguimiento',
      'Se reportan cada trimestre al órgano aprobador.',
    ),
    [],
    encabezado(['Indicador', 'Criterio', `Meta ${String(datos.anio)}`, 'Real', 'Estado']),
  ];
  for (const indicador of datos.indicadores) {
    indicadores.push([
      textoSeguro(indicador.nombre),
      indicador.operador === '>=' ? '≥' : '≤',
      celda(indicador.meta, { format: '0%' }),
      celda(indicador.valor, { format: '0%' }),
      indicador.cumple === null ? 'Pendiente' : indicador.cumple ? 'Cumple' : 'No cumple',
    ]);
  }

  return escribirLibro(
    [
      hojaDelPlan('Portada', [28, 90], portada),
      hojaDelPlan('Matriz riesgos', [10, 9, 36, 26, 28, 12, 14, 8, 11, 16, 11, 60], matriz),
      hojaDelPlan('Trabajos', [9, 38, 44, 34, 24, ...integrantes.map(() => 9), 10], trabajos),
      hojaDelPlan('Cronograma', [44, 12, ...Array.from({ length: 12 }, () => 5)], cronograma),
      hojaDelPlan('Recursos', [44, 14, 18], recursos),
      hojaDelPlan('Carga por persona', [34, 15, 15, 15, 15, 12, 14, 12], carga),
      hojaDelPlan('Indicadores', [52, 10, 14, 14, 22], indicadores),
    ],
    {
      creator: datos.organizacion,
      created: new Date(datos.generadoEn),
      title: `PAAR ${String(datos.anio)}`,
    },
  );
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
