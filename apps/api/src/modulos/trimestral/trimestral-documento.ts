import type { InstantaneaTrimestral } from '@sigaud/shared';
import type { DocumentoDeReporte } from '../reportes/documento.js';

const porcentaje = (valor: number | null): string =>
  valor === null ? 'Sin dato' : `${String(Math.round(valor * 1000) / 10)} %`;

const ESTADO_PLAN: Readonly<Record<string, string>> = {
  borrador: 'Borrador',
  aprobado: 'Aprobado',
  enviado: 'Enviado al ente de control',
};

const RIESGO: Readonly<Record<string, string>> = { alto: 'Alto', medio: 'Medio', bajo: 'Bajo' };

const ESTADO_RIESGO: Readonly<Record<string, string>> = {
  pendiente_gerencia: 'Espera a la Gerencia',
  aprobado: 'Espera al órgano aprobador',
  rechazado: 'Rechazado por la Gerencia',
};

/** El informe trimestral como documento (PDF): las cifras congeladas, tal como las leyó o las leerá el órgano aprobador. */
export function trimestralADocumento(
  instantanea: InstantaneaTrimestral,
  datos: { estado: string; actaOrgano: string | null; generadoPor: string },
): DocumentoDeReporte {
  const { plan } = instantanea;
  const area = (fila: { area: string }): string => fila.area;
  return {
    archivo: `Informe-trimestral-${instantanea.periodo}`,
    titulo: `Informe trimestral de seguimiento ${instantanea.periodo}`,
    subtitulo: `Para el ${instantanea.organoAprobador}, del ${instantanea.desde} al ${instantanea.hasta}`,
    organizacion: instantanea.organizacion,
    generadoEn: instantanea.generadoEn,
    generadoPor: datos.generadoPor,
    horizontal: false,
    secciones: [
      {
        titulo: 'Resumen',
        pares: [
          [
            'Estado del informe',
            datos.estado === 'conocido'
              ? 'Conocido por el órgano aprobador'
              : datos.estado === 'enviado'
                ? 'Enviado'
                : 'Borrador',
          ],
          ...(datos.actaOrgano
            ? ([['Acta del órgano aprobador', datos.actaOrgano]] as [string, string][])
            : []),
          ['Hallazgos vencidos', String(instantanea.vencidos.total)],
          ['Vencidos que se informan al órgano', String(instantanea.vencidos.alOrgano)],
          [
            'Reprogramaciones de tercer nivel',
            String(instantanea.reprogramacionesTercerNivel.length),
          ],
          ['Riesgos asumidos', String(instantanea.riesgosAsumidos.length)],
        ],
      },
      {
        titulo: 'Conclusiones',
        lista: [...instantanea.conclusiones],
        vacio: 'Sin conclusiones en este periodo.',
      },
      {
        titulo: 'Recomendaciones',
        lista: [...instantanea.recomendaciones],
        vacio: 'Sin recomendaciones en este periodo.',
      },
      {
        titulo: 'Estado del PAAR',
        pares: plan
          ? [
              [
                'Plan',
                `PAAR ${String(plan.anio)} · ${ESTADO_PLAN[plan.estado] ?? plan.estado}${plan.numeroActa ? ` (acta ${plan.numeroActa})` : ''}`,
              ],
              [
                'Avance de los trabajos',
                `${String(plan.ejecutadas)} de ${String(plan.planificadas)} (${porcentaje(plan.porcentaje)}; meta ${porcentaje(plan.meta)})`,
              ],
              ['Solicitudes de cambio sin resolver', String(plan.solicitudesPendientes)],
              [
                'Unidades obligatorias sin trabajo ni justificación',
                String(plan.obligatoriasSinTrabajo),
              ],
            ]
          : [['Plan', 'El año no tiene un PAAR.']],
      },
      {
        titulo: 'Cambios al plan en el trimestre',
        tabla: {
          encabezado: ['Fecha', 'Cambio', 'Sobre', 'Motivo'],
          filas: (plan?.cambios ?? []).map((c) => [c.fecha, c.accion, c.objeto, c.motivo ?? '—']),
          anchos: [60, 100, 120, '*'],
        },
        vacio: 'El plan no tuvo cambios formales en el trimestre.',
      },
      {
        titulo: 'Indicadores del plan',
        tabla: {
          encabezado: ['Indicador', 'Meta', 'Real', 'Estado'],
          filas: instantanea.indicadoresDelPlan.map((i) => [
            i.nombre,
            `${i.operador === '>=' ? '≥' : '≤'} ${porcentaje(i.meta)}`,
            i.valor === null ? 'Sin dato' : porcentaje(i.valor),
            i.cumple === null ? 'Pendiente' : i.cumple ? 'Cumple' : 'No cumple',
          ]),
          anchos: ['*', 70, 70, 70],
          numericas: [1, 2],
        },
        vacio: 'El plan no tiene indicadores.',
      },
      {
        titulo: 'Hallazgos vencidos',
        tabla: {
          encabezado: ['Código', 'Hallazgo', 'Área', 'Riesgo', 'Días', 'Reprog.'],
          filas: instantanea.vencidos.filas.map((f) => [
            f.codigo,
            f.titulo,
            area(f),
            RIESGO[f.riesgo] ?? f.riesgo,
            String(f.diasVencido),
            String(f.reprogramaciones),
          ]),
          anchos: [62, '*', 90, 44, 34, 38],
          numericas: [4, 5],
        },
        vacio: 'No hay hallazgos vencidos.',
      },
      {
        titulo: 'Reprogramaciones de tercer nivel',
        tabla: {
          encabezado: ['Código', 'Hallazgo', 'Área', 'Reprog.', 'Estado'],
          filas: instantanea.reprogramacionesTercerNivel.map((r) => [
            r.codigo,
            r.titulo,
            area(r),
            String(r.reprogramaciones),
            r.estado,
          ]),
          anchos: [62, '*', 90, 38, 60],
          numericas: [3],
        },
        vacio: 'No hubo reprogramaciones de tercer nivel en el trimestre.',
      },
      {
        titulo: 'Riesgos asumidos',
        tabla: {
          encabezado: ['Código', 'Hallazgo', 'Área', 'Situación', 'Acta'],
          filas: instantanea.riesgosAsumidos.map((r) => [
            r.codigo,
            r.titulo,
            area(r),
            r.conocidoEn ? `Conocido el ${r.conocidoEn}` : (ESTADO_RIESGO[r.estado] ?? r.estado),
            r.actaOrgano ?? '—',
          ]),
          anchos: [62, '*', 90, 100, 60],
        },
        vacio: 'No hay riesgos asumidos.',
      },
      {
        titulo: 'Descargos aceptados',
        tabla: {
          encabezado: ['Código', 'Hallazgo', 'Área', 'Cierre'],
          filas: instantanea.descargosAceptados.map((d) => [
            d.codigo,
            d.titulo,
            area(d),
            d.cerradoEl ?? '—',
          ]),
          anchos: [62, '*', 100, 60],
        },
        vacio: 'No se aceptaron descargos en el trimestre.',
      },
    ],
    nota: 'Las cifras de este informe se congelaron al generarlo: no cambian aunque después se actualicen los hallazgos.',
  };
}
