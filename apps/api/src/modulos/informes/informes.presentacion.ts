import {
  permisosEfectivos,
  type AccionesInforme,
  type EstadoInforme,
  type OrigenInforme,
  type RespuestaDetalleInforme,
  type RespuestaPapelTrabajo,
  type RespuestaPreparacion,
  type RespuestaResultadoEncuesta,
  type RespuestaResumenInforme,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { formatearFechaNegocio } from '../../comun/fechas.js';
import { puedeCargarseHallazgo } from '../../dominio/hallazgo.js';
import {
  puedeDevolverse,
  puedeEmitirse,
  puedeEnviarseARevision,
  puedeModificarse,
  puedeRetirarse,
} from '../../dominio/informe.js';
import type { InformeConContexto, InformeResumen } from './informes.repositorio.js';

export function presentarResumenInforme(informe: InformeResumen): RespuestaResumenInforme {
  return {
    id: informe.id,
    codigo: informe.codigo,
    asunto: informe.asunto,
    origen: informe.origen as OrigenInforme,
    estado: informe.estado as EstadoInforme,
    emitidoEn: informe.emitidoEn?.toISOString() ?? null,
    version: informe.version,
  };
}

/**
 * Acciones disponibles para quien consulta (02 §2): el permiso del rol más la relación con el informe
 * (dueño o no) y su estado. Es la misma regla que aplica el servidor; la interfaz solo la muestra.
 */
export function accionesDelInforme(
  informe: InformeResumen & { creadoPor: string | null },
  actor: Actor,
  duenoEsJefatura: boolean,
  acusePendiente: boolean,
): AccionesInforme {
  const permisos = permisosEfectivos(actor.rolBase, actor.auditorAdicional ?? false);
  const estado = informe.estado as EstadoInforme;
  const esDueno = informe.creadoPor !== null && informe.creadoPor === actor.usuarioId;
  const abierto = estado !== 'emitido';
  return {
    editar:
      permisos.has('informe.editar_borrador') && esDueno && puedeModificarse(estado).permitido,
    eliminar:
      permisos.has('informe.eliminar_borrador') && esDueno && puedeModificarse(estado).permitido,
    enviarRevision:
      permisos.has('informe.enviar_revision') &&
      esDueno &&
      puedeEnviarseARevision(estado, duenoEsJefatura).permitido,
    retirar: permisos.has('informe.retirar') && esDueno && puedeRetirarse(estado).permitido,
    devolver: permisos.has('informe.devolver') && puedeDevolverse(estado, esDueno).permitido,
    // Solo el estado y la segregación: lo que falta para emitir lo explica el panel de preparación.
    emitir:
      permisos.has('informe.emitir') &&
      puedeEmitirse({
        estado,
        duenoEsJefatura,
        actorEsDueno: esDueno,
        preparacion: { papelesTotal: 0, papelesRevisados: 0, reunionRegistrada: true },
      }).permitido,
    revertirEmision: permisos.has('informe.revertir_emision') && estado === 'emitido',
    darAcuse: permisos.has('informe.dar_acuse') && estado === 'emitido' && acusePendiente,
    registrarReunion: permisos.has('informe.registrar_reunion_cierre') && esDueno && abierto,
    cargarHallazgos:
      permisos.has('hallazgo.crear') && esDueno && puedeCargarseHallazgo(estado).permitido,
    subirPapeles:
      permisos.has('papel_trabajo.subir') &&
      (esDueno || actor.rolBase === 'jefatura_auditoria') &&
      abierto,
    revisarPapeles: permisos.has('papel_trabajo.revisar') && abierto,
  };
}

/**
 * Los papeles de trabajo son material interno del equipo de auditoría: Gerencia, el órgano aprobador y los
 * auditados ven el informe emitido, pero no sus papeles.
 */
export function veLosPapeles(actor: Actor): boolean {
  return actor.rolBase === 'auditor' || actor.rolBase === 'jefatura_auditoria';
}

/** Destinatario de la distribución que corresponde al rol (Gerencia o el órgano aprobador). */
const DESTINATARIO_POR_ROL: Partial<Record<string, string>> = {
  gerencia: 'gerencia',
  organo_aprobador: 'organo_aprobador',
};

function tieneAcusePendiente(
  { distribuciones }: InformeConContexto['informe'],
  actor: Actor,
): boolean {
  const destinatario = DESTINATARIO_POR_ROL[actor.rolBase];
  return distribuciones.some((d) => d.destinatario === destinatario && d.acuseEn === null);
}

/** Papeles de trabajo del informe con los nombres de quien los subió y de quien les dio el visto bueno. */
export function presentarPapeles({
  informe,
  nombres,
}: Pick<InformeConContexto, 'informe' | 'nombres'>): RespuestaPapelTrabajo[] {
  const nombreDe = (id: string): string => nombres.get(id) ?? 'Usuario';
  return informe.papelesTrabajo.map((papel) => ({
    id: papel.id,
    nombre: papel.nombre,
    tipo: papel.tipo === 'sharepoint' ? 'sharepoint' : 'nas',
    url: papel.url,
    archivoId: papel.archivoId,
    tamanoBytes: papel.archivo ? Number(papel.archivo.tamanoBytes) : null,
    sha256: papel.archivo?.sha256 ?? null,
    subidoPor: nombreDe(papel.subidoPor),
    subidoEn: papel.subidoEn.toISOString(),
    revisado: papel.revisadoEn !== null,
    revisadoPor: papel.revisadoPor ? nombreDe(papel.revisadoPor) : null,
    revisadoEn: papel.revisadoEn?.toISOString() ?? null,
  }));
}

/** Detalle del informe con el panel «Control del informe» (RF-37). */
export function presentarDetalleInforme(
  contexto: InformeConContexto,
  preparacion: RespuestaPreparacion,
  encuesta: RespuestaResultadoEncuesta,
  actor: Actor,
): RespuestaDetalleInforme {
  const { informe, nombres, duenoEsJefatura } = contexto;
  return {
    ...presentarResumenInforme(informe),
    actividad: informe.actividad,
    dueno: informe.creadoPor
      ? { id: informe.creadoPor, nombre: nombres.get(informe.creadoPor) ?? 'Usuario' }
      : null,
    notaDevolucion: informe.notaDevolucion,
    carpetaNas: informe.carpetaNas,
    cantidadHallazgos: informe._count.hallazgos,
    papelesTrabajo: veLosPapeles(actor) ? presentarPapeles(contexto) : [],
    reunionCierre: informe.reunionCierre
      ? {
          realizadaEl: formatearFechaNegocio(informe.reunionCierre.realizadaEl),
          numeroActa: informe.reunionCierre.numeroActa,
          asistentes: informe.reunionCierre.asistentes,
          respuestaEscrita: informe.reunionCierre.respuestaEscrita,
        }
      : null,
    distribuciones: informe.distribuciones.map((distribucion) => ({
      destinatario: distribucion.destinatario,
      acuseEn: distribucion.acuseEn?.toISOString() ?? null,
    })),
    preparacion,
    encuesta: veLosPapeles(actor) && informe.estado === 'emitido' ? encuesta : null,
    acciones: accionesDelInforme(
      informe,
      actor,
      duenoEsJefatura,
      tieneAcusePendiente(informe, actor),
    ),
  };
}
