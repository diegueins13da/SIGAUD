import { formatearFechaNegocio } from '../../comun/fechas.js';
import type { InformeDetalle, InformeResumen } from './informes.repositorio.js';

export function presentarResumenInforme(informe: InformeResumen) {
  return {
    id: informe.id,
    codigo: informe.codigo,
    asunto: informe.asunto,
    origen: informe.origen,
    estado: informe.estado,
    emitidoEn: informe.emitidoEn?.toISOString() ?? null,
    version: informe.version,
  };
}

/** Detalle del informe con los datos de su control de emisión (RF-37). */
export function presentarDetalleInforme(informe: InformeDetalle) {
  return {
    ...presentarResumenInforme(informe),
    actividad: informe.actividad,
    notaDevolucion: informe.notaDevolucion,
    cantidadHallazgos: informe._count.hallazgos,
    papelesTrabajo: informe.papelesTrabajo.map((papel) => ({
      id: papel.id,
      nombre: papel.nombre,
      tipo: papel.tipo,
      revisado: papel.revisadoEn !== null,
    })),
    reunionCierre: informe.reunionCierre
      ? {
          realizadaEl: formatearFechaNegocio(informe.reunionCierre.realizadaEl),
          numeroActa: informe.reunionCierre.numeroActa,
          respuestaEscrita: informe.reunionCierre.respuestaEscrita,
        }
      : null,
    distribuciones: informe.distribuciones.map((distribucion) => ({
      destinatario: distribucion.destinatario,
      acuseEn: distribucion.acuseEn?.toISOString() ?? null,
    })),
  };
}
