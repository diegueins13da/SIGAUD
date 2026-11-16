import type { RespuestaReportePaar, RespuestaReporteVencidos } from '@sigaud/shared';
import type { DocumentoDeReporte } from './documento.js';

const NOMBRE_DE_ESTADO_HALLAZGO: Record<string, string> = {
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

const NOMBRE_DE_ESTADO_ACTIVIDAD: Record<string, string> = {
  planificada: 'Planificada',
  inicio_por_aprobar: 'Inicio por aprobar',
  en_ejecucion: 'En ejecución',
  reprogramada: 'Reprogramada',
  ejecutada: 'Ejecutada',
  cancelada: 'Cancelada',
};

const NOMBRE_DE_TIPO_SOLICITUD: Record<string, string> = {
  agregar: 'Agregar un trabajo',
  modificar: 'Modificar un trabajo',
  reprogramar: 'Reprogramar un trabajo',
  cancelar: 'Cancelar un trabajo',
};

const NOMBRE_DE_RIESGO: Record<string, string> = { alto: 'Alto', medio: 'Medio', bajo: 'Bajo' };
const NOMBRE_DE_TRAMO: Record<string, string> = {
  '1_30': '1 a 30 días',
  '31_60': '31 a 60 días',
  '61_90': '61 a 90 días',
  mas_90: 'Más de 90 días',
};
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const fecha = (texto: string): string => texto.split('-').reverse().join('/');
const nombreDeMes = (mes: number): string => MESES[mes - 1] ?? String(mes);
const texto = (valor: number): string => String(valor);

export function documentoDeVencidos(reporte: RespuestaReporteVencidos): DocumentoDeReporte {
  const { indicadores, umbrales } = reporte;
  return {
    archivo: `reporte-vencidos-${reporte.hoy}`,
    titulo: 'Vencidos y escalamiento',
    subtitulo: `Hallazgos de los informes emitidos, al ${fecha(reporte.hoy)}`,
    organizacion: reporte.organizacion,
    generadoEn: reporte.generadoEn,
    generadoPor: reporte.generadoPor,
    horizontal: true,
    secciones: [
      { titulo: 'Objetivo', lista: [reporte.objetivo] },
      { titulo: 'Resumen', lista: reporte.resumen },
      {
        titulo: 'Indicadores',
        pares: [
          ['Hallazgos abiertos', texto(indicadores.abiertos)],
          ['Vencidos', texto(indicadores.vencidos)],
          [
            `En escalamiento (${texto(umbrales.escalamientoDias)} días o más)`,
            texto(indicadores.enEscalamiento),
          ],
          [
            `Para el órgano aprobador (${texto(umbrales.organoDias)} días o más)`,
            texto(indicadores.alOrgano),
          ],
          ['Vencidos de riesgo alto', texto(indicadores.riesgoAlto)],
          ['Reprogramados 3 veces o más', texto(indicadores.reprogramadosTercerNivel)],
          ['Verificaciones posteriores vencidas', texto(indicadores.verificacionesVencidas)],
          [
            `Esperando una decisión interna ${texto(umbrales.decisionDias)} días o más`,
            texto(indicadores.decisionesEstancadas),
          ],
        ],
      },
      { titulo: 'Conclusiones', lista: reporte.conclusiones },
      {
        titulo: 'Recomendaciones',
        lista: reporte.recomendaciones,
        vacio: 'Sin recomendaciones: ninguna regla del análisis se activó.',
      },
      {
        titulo: 'Vencidos por antigüedad',
        tabla: {
          encabezado: ['Antigüedad', 'Hallazgos'],
          filas: reporte.tramos.map((tramo) => [
            NOMBRE_DE_TRAMO[tramo.tramo] ?? tramo.tramo,
            texto(tramo.cantidad),
          ]),
          anchos: ['*', 80],
          numericas: [1],
        },
      },
      {
        titulo: 'Vencidos por área',
        tabla: {
          encabezado: ['Área', 'Vencidos', 'Abiertos', 'Más antiguo (días)'],
          filas: reporte.porArea.map((fila) => [
            fila.nombre,
            texto(fila.vencidos),
            texto(fila.abiertos),
            texto(fila.masAntiguoDias),
          ]),
          anchos: ['*', 60, 60, 90],
          numericas: [1, 2, 3],
        },
        vacio: 'No hay áreas con hallazgos vencidos.',
      },
      {
        titulo: 'Hallazgos vencidos',
        tabla: {
          encabezado: [
            'Hallazgo',
            'Informe',
            'Riesgo',
            'Área',
            'Compromiso',
            'Días vencido',
            'Reprog.',
            'Quién actúa',
            'Siguiente acción',
          ],
          filas: reporte.vencidos.map((fila) => [
            fila.codigo,
            fila.informe,
            NOMBRE_DE_RIESGO[fila.riesgo] ?? fila.riesgo,
            fila.area,
            fecha(fila.fechaCompromiso),
            texto(fila.diasVencido),
            texto(fila.reprogramaciones),
            fila.responsable,
            fila.accion,
          ]),
          anchos: [62, 52, 36, 80, 52, 40, 32, 90, '*'],
          numericas: [5, 6],
        },
        vacio: 'No hay hallazgos vencidos.',
      },
      {
        titulo: 'Verificaciones vencidas',
        tabla: {
          encabezado: ['Hallazgo', 'Informe', 'Área', 'Vencía el', 'Días vencida'],
          filas: reporte.verificaciones.map((fila) => [
            fila.hallazgo,
            fila.informe,
            fila.area,
            fecha(fila.venceEl),
            texto(fila.diasVencida),
          ]),
          anchos: [80, 70, '*', 70, 60],
          numericas: [4],
        },
        vacio: 'No hay verificaciones posteriores vencidas.',
      },
      {
        titulo: 'Esperando decisión',
        tabla: {
          encabezado: ['Hallazgo', 'Informe', 'Área', 'Estado', 'Días esperando'],
          filas: reporte.enEspera.map((fila) => [
            fila.codigo,
            fila.informe,
            fila.area,
            NOMBRE_DE_ESTADO_HALLAZGO[fila.estado] ?? fila.estado,
            texto(fila.dias),
          ]),
          anchos: [80, 70, '*', 130, 70],
          numericas: [4],
        },
        vacio: 'Ningún hallazgo espera una decisión interna por más del umbral.',
      },
    ],
    nota: 'Las conclusiones y recomendaciones las producen reglas explícitas sobre las cifras de este reporte; no son opinión. Los niveles de escalamiento salen de la regla de alertas de la cooperativa.',
  };
}

export function documentoDelPaar(reporte: RespuestaReportePaar): DocumentoDeReporte {
  const { avance } = reporte;
  const filaDeTrabajo = (fila: {
    codigo: string;
    nombre: string;
    estado: string;
    mesInicio: number;
    mesFin: number;
  }): string[] => [
    fila.codigo,
    fila.nombre,
    NOMBRE_DE_ESTADO_ACTIVIDAD[fila.estado] ?? fila.estado,
    fila.mesInicio === fila.mesFin
      ? nombreDeMes(fila.mesInicio)
      : `${nombreDeMes(fila.mesInicio)} a ${nombreDeMes(fila.mesFin)}`,
  ];
  const encabezadoTrabajos = ['Código', 'Trabajo', 'Estado', 'Meses'];
  const anchosTrabajos: (number | '*')[] = [50, '*', 90, 110];
  return {
    archivo: `reporte-paar-${String(reporte.anio)}-${String(reporte.mes).padStart(2, '0')}`,
    titulo: `Resumen mensual del PAAR ${String(reporte.anio)}`,
    subtitulo: `Corte: ${nombreDeMes(reporte.mes)} de ${String(reporte.anio)} (al ${fecha(reporte.hoy)})`,
    organizacion: reporte.organizacion,
    generadoEn: reporte.generadoEn,
    generadoPor: reporte.generadoPor,
    horizontal: false,
    secciones: [
      { titulo: 'Objetivo', lista: [reporte.objetivo] },
      { titulo: 'Resumen', lista: reporte.resumen },
      {
        titulo: 'Indicadores',
        pares: [
          [
            'Avance a la fecha',
            avance.porcentaje === null
              ? '—'
              : `${texto(avance.porcentaje)} % (${texto(avance.ejecutadas)} de ${texto(avance.planificadas)})${avance.meta === null ? '' : ` · meta ${avance.operador === '<=' ? '≤' : '≥'} ${texto(avance.meta)} %`}`,
          ],
          ['Trabajos vigentes', texto(reporte.vigentes)],
          ['Ejecutados en el año', texto(reporte.ejecutadasEnElAnio)],
          ['Trabajos atrasados', texto(reporte.atrasadas.length)],
          ['Trabajos no planificados', texto(reporte.noPlanificadas)],
          ['Solicitudes de cambio pendientes', texto(reporte.solicitudes.length)],
        ],
      },
      { titulo: 'Conclusiones', lista: reporte.conclusiones },
      {
        titulo: 'Recomendaciones',
        lista: reporte.recomendaciones,
        vacio: 'Sin recomendaciones: ninguna regla del análisis se activó.',
      },
      {
        titulo: 'Trabajos atrasados',
        tabla: {
          encabezado: [...encabezadoTrabajos, 'Meses de atraso'],
          filas: reporte.atrasadas.map((fila) => [
            ...filaDeTrabajo(fila),
            texto(fila.mesesDeAtraso),
          ]),
          anchos: [50, '*', 80, 100, 50],
          numericas: [4],
        },
        vacio: 'No hay trabajos atrasados.',
      },
      {
        titulo: 'Trabajos de este mes',
        tabla: {
          encabezado: encabezadoTrabajos,
          filas: reporte.delMes.map(filaDeTrabajo),
          anchos: anchosTrabajos,
        },
        vacio: 'No hay trabajos pendientes para este mes.',
      },
      {
        titulo: 'Próximos trabajos',
        tabla: {
          encabezado: encabezadoTrabajos,
          filas: reporte.proximas.map(filaDeTrabajo),
          anchos: anchosTrabajos,
        },
        vacio: 'No hay trabajos que empiecen en los próximos dos meses.',
      },
      {
        titulo: 'Solicitudes pendientes',
        tabla: {
          encabezado: ['Tipo', 'Trabajo', 'Motivo', 'Solicitada el', 'Días esperando'],
          filas: reporte.solicitudes.map((fila) => [
            NOMBRE_DE_TIPO_SOLICITUD[fila.tipo] ?? fila.tipo,
            fila.codigoActividad ?? '—',
            fila.motivo,
            fecha(fila.solicitadaEl),
            texto(fila.diasEsperando),
          ]),
          anchos: [90, 45, '*', 60, 50],
          numericas: [4],
        },
        vacio: 'No hay solicitudes de cambio pendientes.',
      },
      {
        titulo: 'Unidades obligatorias sin trabajo',
        tabla: {
          encabezado: ['Unidad', 'Nombre', 'Nivel', 'Justificación'],
          filas: reporte.obligatoriasSinTrabajo.map((fila) => [
            fila.codigo,
            fila.nombre,
            fila.nivel,
            fila.justificada ? 'Con justificación' : 'Sin justificar',
          ]),
          anchos: [50, '*', 70, 90],
        },
        vacio: 'Todas las unidades de programación obligatoria tienen un trabajo.',
      },
      {
        titulo: 'Trabajos por estado',
        tabla: {
          encabezado: ['Estado', 'Trabajos'],
          filas: reporte.porEstado.map((fila) => [
            NOMBRE_DE_ESTADO_ACTIVIDAD[fila.estado] ?? fila.estado,
            texto(fila.cantidad),
          ]),
          anchos: ['*', 70],
          numericas: [1],
        },
      },
    ],
    nota: 'Las conclusiones y recomendaciones las producen reglas explícitas sobre las cifras de este reporte; no son opinión. El avance se mide contra los trabajos que ya debían estar terminados al mes del corte.',
  };
}
