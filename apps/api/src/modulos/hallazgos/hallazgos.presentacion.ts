import { formatearFechaNegocio } from '../../comun/fechas.js';
import type { HallazgoDetalle, HallazgoResumen } from './hallazgos.repositorio.js';

const fechaONulo = (fecha: Date | null): string | null =>
  fecha ? formatearFechaNegocio(fecha) : null;

/** Fila de la lista de hallazgos. Los identificadores y fechas salen como los define la API (05 §1). */
export function presentarResumenHallazgo(hallazgo: HallazgoResumen) {
  return {
    id: hallazgo.id,
    codigo: hallazgo.codigo,
    titulo: hallazgo.titulo,
    riesgo: hallazgo.riesgo,
    estado: hallazgo.estado,
    origen: hallazgo.origen,
    informe: hallazgo.informe,
    cargo: hallazgo.cargo,
    fechaCompromiso: fechaONulo(hallazgo.fechaCompromiso),
    porcentajeAvance: hallazgo.porcentajeAvance,
    cantidadReprogramaciones: hallazgo.cantidadReprogramaciones,
    version: hallazgo.version,
  };
}

/** Detalle completo: plan, riesgo asumido, reprogramaciones, entregable, evidencias, verificación y eventos. */
export function presentarDetalleHallazgo(hallazgo: HallazgoDetalle) {
  const planAccion = hallazgo.planesAccion[0];
  const riesgoAsumido = hallazgo.riesgosAsumidos[0];
  return {
    ...presentarResumenHallazgo(hallazgo),
    condicion: hallazgo.condicion,
    criterio: hallazgo.criterio,
    causaRaiz: hallazgo.causaRaiz,
    recomendacion: hallazgo.recomendacion,
    levantadoPor: hallazgo.nombreLevantadoPor,
    fechaCompromisoOriginal: fechaONulo(hallazgo.fechaCompromisoOriginal),
    cerradoEl: fechaONulo(hallazgo.cerradoEl),
    reincidenciaDe: hallazgo.reincidenciaDe,
    planAccion: planAccion
      ? {
          postura: planAccion.postura,
          estado: planAccion.estado,
          accion: planAccion.accion,
          ejecutor: planAccion.ejecutor,
          fechaPropuesta: fechaONulo(planAccion.fechaPropuesta),
          excedePlazo: planAccion.excedePlazo,
          argumento: planAccion.argumento,
          notaRevision: planAccion.notaRevision,
        }
      : null,
    riesgoAsumido: riesgoAsumido
      ? {
          estado: riesgoAsumido.estado,
          justificacion: riesgoAsumido.justificacion,
          actaOrgano: riesgoAsumido.actaOrgano,
        }
      : null,
    reprogramaciones: hallazgo.reprogramaciones.map((reprogramacion) => ({
      id: reprogramacion.id,
      fechaOrigen: formatearFechaNegocio(reprogramacion.fechaOrigen),
      fechaNueva: formatearFechaNegocio(reprogramacion.fechaNueva),
      motivo: reprogramacion.motivo,
      nivel: reprogramacion.nivel,
      estado: reprogramacion.estado,
    })),
    entregable: hallazgo.entregable
      ? {
          descripcion: hallazgo.entregable.descripcion,
          estado: hallazgo.entregable.estado,
          evidencias: hallazgo.entregable.evidencias.map((evidencia) => ({
            id: evidencia.id,
            nombre: evidencia.nombreMostrado,
            tipo: evidencia.tipo,
            version: evidencia.version,
            sha256: evidencia.sha256,
            subidoEn: evidencia.subidoEn.toISOString(),
          })),
        }
      : null,
    verificacionPosterior: hallazgo.verificacionPosterior
      ? {
          venceEl: formatearFechaNegocio(hallazgo.verificacionPosterior.venceEl),
          resultado: hallazgo.verificacionPosterior.resultado,
          nota: hallazgo.verificacionPosterior.nota,
        }
      : null,
    eventos: hallazgo.eventos.map((evento) => ({
      id: evento.id.toString(),
      tipo: evento.tipo,
      nombreActor: evento.nombreActor,
      ocurridoEn: evento.ocurridoEn.toISOString(),
    })),
  };
}
