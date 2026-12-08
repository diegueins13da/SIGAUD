import {
  alertaDeHallazgo,
  type EstadoHallazgo,
  type EstadoEntregable,
  type NivelReprogramacion,
  type ResultadoVerificacion,
  type EstadoRiesgoAsumido,
  type EstadoInforme,
  type OrigenInforme,
  type RiesgoHallazgo,
  type RespuestaResumenHallazgo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { formatearFechaNegocio } from '../../comun/fechas.js';
import { puedeModificarseHallazgo } from '../../dominio/hallazgo.js';
import {
  nivelDeReprogramacion,
  puedeDecidirseReprogramacion,
  puedeSolicitarseReprogramacion,
} from '../../dominio/reprogramacion.js';
import {
  estaVencidaLaVerificacion,
  puedeRegistrarseVerificacion,
} from '../../dominio/verificacion-posterior.js';
import { puedeReabrirse, puedeRevisarEvidencias } from '../../dominio/cierre-hallazgo.js';
import { puedeCargarseEvidencia, puedeRetirarseEnvio } from '../../dominio/evidencia.js';
import { puedeDecidirseRiesgo, puedeTomarseConocimiento } from '../../dominio/riesgo-asumido.js';
import {
  fechaLimiteDelPlazo,
  plazoMaximoEnDias,
  puedeDecidirDiscrepancia,
  puedeResponderse,
  puedeRevisarPlan,
} from '../../dominio/respuesta-hallazgo.js';
import { esDueno } from '../../dominio/propiedad.js';
import type { ContextoAlertas, HallazgoDetalle, HallazgoResumen } from './hallazgos.repositorio.js';

const fechaONulo = (fecha: Date | null): string | null =>
  fecha ? formatearFechaNegocio(fecha) : null;

/** Fila de la lista de hallazgos. Los identificadores y fechas salen como los define la API (05 §1). */
export function presentarResumenHallazgo(
  hallazgo: HallazgoResumen,
  actor: Actor,
  contexto: ContextoAlertas,
): RespuestaResumenHallazgo {
  const estado = hallazgo.estado as EstadoHallazgo;
  const fechaCompromiso = fechaONulo(hallazgo.fechaCompromiso);
  const dueno = esDueno(actor, { duenoId: hallazgo.levantadoPor });
  const actorEsJefatura = actor.rolBase === 'jefatura_auditoria';
  const riesgoVigente = hallazgo.riesgosAsumidos[0];
  const reprogramacionPendiente = hallazgo.reprogramaciones.find(
    (reprogramacion) => reprogramacion.estado === 'pendiente',
  );
  const estadoEntregable = hallazgo.entregable?.estado as EstadoEntregable | undefined;
  const areaDelHallazgo =
    hallazgo.informe.estado === 'emitido' && contexto.cargosDelActor.has(hallazgo.cargo.id);
  const puedeGestionar =
    areaDelHallazgo &&
    estadoEntregable !== undefined &&
    puedeCargarseEvidencia({ estadoHallazgo: estado, estadoEntregable }).permitido;
  const puedeModificar =
    dueno &&
    puedeModificarseHallazgo({
      estadoInforme: hallazgo.informe.estado as EstadoInforme,
      estadoHallazgo: estado,
    }).permitido;
  return {
    id: hallazgo.id,
    codigo: hallazgo.codigo,
    titulo: hallazgo.titulo,
    riesgo: hallazgo.riesgo as RiesgoHallazgo,
    estado,
    origen: hallazgo.origen as OrigenInforme,
    informe: { id: hallazgo.informe.id, codigo: hallazgo.informe.codigo },
    cargo: hallazgo.cargo,
    fechaCompromiso,
    porcentajeAvance: hallazgo.porcentajeAvance,
    cantidadReprogramaciones: hallazgo.cantidadReprogramaciones,
    version: hallazgo.version,
    alerta: alertaDeHallazgo(estado, fechaCompromiso, contexto.hoy, contexto.diasPorVencer),
    acciones: {
      editar: puedeModificar,
      eliminar: puedeModificar,
      responder:
        hallazgo.informe.estado === 'emitido' &&
        contexto.cargosDelActor.has(hallazgo.cargo.id) &&
        puedeResponderse(estado).permitido,
      revisarPlan: puedeRevisarPlan({
        estadoHallazgo: estado,
        actorEsDueno: dueno,
        actorEsJefatura,
      }).permitido,
      decidirDiscrepancia: puedeDecidirDiscrepancia({ estadoHallazgo: estado, actorEsDueno: dueno })
        .permitido,
      solicitarReprogramacion:
        areaDelHallazgo &&
        puedeSolicitarseReprogramacion({
          estadoHallazgo: estado,
          hayPendiente: reprogramacionPendiente !== undefined,
        }).permitido,
      decidirReprogramacion:
        reprogramacionPendiente !== undefined &&
        estado === 'en_curso' &&
        puedeDecidirseReprogramacion({
          nivel: reprogramacionPendiente.nivel as NivelReprogramacion,
          actorEsDueno: dueno,
          rolActor: actor.rolBase,
        }).permitido,
      registrarVerificacion: puedeRegistrarseVerificacion({
        estadoHallazgo: estado,
        verificacionPendiente:
          hallazgo.verificacionPosterior !== null &&
          hallazgo.verificacionPosterior.resultado === null,
        actorEsDueno: dueno,
        resultado: 'confirmada',
        nota: undefined,
      }).permitido,
      validarEvidencias: puedeRevisarEvidencias({
        nivel: 'auditor',
        estadoHallazgo: estado,
        actorEsDueno: dueno,
        actorEsJefatura,
      }).permitido,
      aprobarCierre: puedeRevisarEvidencias({
        nivel: 'jefatura',
        estadoHallazgo: estado,
        actorEsDueno: dueno,
        actorEsJefatura,
      }).permitido,
      reabrir: puedeReabrirse({
        estadoHallazgo: estado,
        actorEsDueno: dueno,
        verificacionRegistrada: hallazgo.verificacionPosterior?.resultado != null,
      }).permitido,
      gestionarEvidencias: puedeGestionar,
      enviarEvidencias: puedeGestionar,
      retirarEnvio:
        areaDelHallazgo &&
        estadoEntregable !== undefined &&
        puedeRetirarseEnvio({ estadoHallazgo: estado, estadoEntregable }).permitido,
      decidirRiesgo:
        actor.rolBase === 'gerencia' &&
        riesgoVigente !== undefined &&
        puedeDecidirseRiesgo({
          estadoHallazgo: estado,
          estadoRiesgo: riesgoVigente.estado as EstadoRiesgoAsumido,
        }).permitido,
      tomarConocimiento:
        actor.rolBase === 'organo_aprobador' &&
        riesgoVigente !== undefined &&
        puedeTomarseConocimiento({
          estadoHallazgo: estado,
          estadoRiesgo: riesgoVigente.estado as EstadoRiesgoAsumido,
          acta: 'x',
        }).permitido,
    },
  };
}

/** De los datos de un evento solo salen los valores simples (texto, número, sí/no, vacío): nunca estructuras anidadas. */
function datosSimples(datos: unknown): Record<string, string | number | boolean | null> {
  if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) return {};
  const simples = Object.entries(datos as Record<string, unknown>).flatMap(
    ([clave, valor]): [string, string | number | boolean | null][] =>
      valor === null ||
      typeof valor === 'string' ||
      typeof valor === 'number' ||
      typeof valor === 'boolean'
        ? [[clave, valor]]
        : [],
  );
  return Object.fromEntries(simples);
}

/** Detalle completo: plan, riesgo asumido, reprogramaciones, entregable, evidencias, verificación y eventos. */
export function presentarDetalleHallazgo(
  hallazgo: HallazgoDetalle,
  actor: Actor,
  contexto: ContextoAlertas,
) {
  const planAccion = hallazgo.planesAccion[0];
  const riesgoAsumido = hallazgo.riesgosAsumidos[0];
  return {
    ...presentarResumenHallazgo(hallazgo, actor, contexto),
    condicion: hallazgo.condicion,
    criterio: hallazgo.criterio,
    causaRaiz: hallazgo.causaRaiz,
    recomendacion: hallazgo.recomendacion,
    levantadoPor: hallazgo.nombreLevantadoPor,
    proximaReprogramacion: nivelDeReprogramacion(hallazgo.cantidadReprogramaciones),
    plazoMaximo: {
      dias: plazoMaximoEnDias(hallazgo.riesgo as RiesgoHallazgo, contexto.plazos),
      fechaLimite: fechaLimiteDelPlazo(
        contexto.hoy,
        plazoMaximoEnDias(hallazgo.riesgo as RiesgoHallazgo, contexto.plazos),
      ),
    },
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
          motivoRechazo: riesgoAsumido.motivoRechazo,
          actaOrgano: riesgoAsumido.actaOrgano,
          decididoEn: riesgoAsumido.decididoEn?.toISOString() ?? null,
          conocidoEn: riesgoAsumido.conocidoEn?.toISOString() ?? null,
        }
      : null,
    reprogramaciones: hallazgo.reprogramaciones.map((reprogramacion) => ({
      id: reprogramacion.id,
      fechaOrigen: formatearFechaNegocio(reprogramacion.fechaOrigen),
      fechaNueva: formatearFechaNegocio(reprogramacion.fechaNueva),
      motivo: reprogramacion.motivo,
      nivel: reprogramacion.nivel as NivelReprogramacion,
      estado: reprogramacion.estado,
      notaDecision: reprogramacion.notaDecision,
    })),
    entregable: hallazgo.entregable
      ? {
          descripcion: hallazgo.entregable.descripcion,
          estado: hallazgo.entregable.estado,
          notaDevolucion: hallazgo.entregable.notaDevolucion,
          evidencias: hallazgo.entregable.evidencias.map((evidencia) => ({
            id: evidencia.id,
            nombre: evidencia.nombreMostrado,
            tipo: evidencia.tipo,
            version: evidencia.version,
            sha256: evidencia.sha256,
            tamanoBytes: Number(evidencia.tamanoBytes),
            url: evidencia.url,
            archivoId: evidencia.archivoId,
            subidoEn: evidencia.subidoEn.toISOString(),
          })),
        }
      : null,
    verificacionPosterior: hallazgo.verificacionPosterior
      ? {
          venceEl: formatearFechaNegocio(hallazgo.verificacionPosterior.venceEl),
          vencida: estaVencidaLaVerificacion(
            formatearFechaNegocio(hallazgo.verificacionPosterior.venceEl),
            contexto.hoy,
          ),
          resultado: hallazgo.verificacionPosterior.resultado as ResultadoVerificacion | null,
          nota: hallazgo.verificacionPosterior.nota,
          verificadoEn: hallazgo.verificacionPosterior.verificadoEn?.toISOString() ?? null,
          hallazgoNuevo: hallazgo.verificacionPosterior.hallazgoNuevo,
        }
      : null,
    eventos: hallazgo.eventos.map((evento) => ({
      id: evento.id.toString(),
      tipo: evento.tipo,
      nombreActor: evento.nombreActor,
      ocurridoEn: evento.ocurridoEn.toISOString(),
      datos: datosSimples(evento.datos),
    })),
  };
}

/** Texto de cada columna de la exportación. */
/** Nombres de estado como los ve la persona en la pantalla (mismos textos que la interfaz). */
const ESTADO_EXPORTACION: Readonly<Record<string, string>> = {
  esperando_respuesta: 'Sin plan · responder',
  plan_por_aprobar_auditor: 'Plan por aprobar',
  plan_por_aprobar_jefatura: 'Plan · aprueba la Jefatura',
  plan_devuelto: 'Plan devuelto',
  discrepancia: 'Discrepa',
  riesgo_por_aprobar_gerencia: 'Riesgo por aprobar',
  en_curso: 'En curso',
  evidencia_por_validar_auditor: 'Por validar',
  evidencia_por_aprobar_jefatura: 'Aprobación de la Jefatura',
  completado: 'Completado',
  riesgo_asumido: 'Riesgo asumido',
  desestimado: 'Desestimado',
};

/** Fecha AAAA-MM-DD como DD/MM/AAAA, la forma en que se lee en Ecuador. */
function fechaExportacion(fecha: string | null): string {
  if (fecha === null) return '';
  const [anio, mes, dia] = fecha.split('-');
  return `${dia ?? ''}/${mes ?? ''}/${anio ?? ''}`;
}

export function filaDeExportacion(hallazgo: HallazgoResumen, contexto: ContextoAlertas): string[] {
  const alerta = alertaDeHallazgo(
    hallazgo.estado as EstadoHallazgo,
    fechaONulo(hallazgo.fechaCompromiso),
    contexto.hoy,
    contexto.diasPorVencer,
  );
  return [
    hallazgo.codigo,
    hallazgo.informe.codigo,
    hallazgo.origen,
    hallazgo.titulo,
    hallazgo.riesgo,
    hallazgo.cargo.area,
    ESTADO_EXPORTACION[hallazgo.estado] ?? hallazgo.estado,
    alerta ?? '',
    fechaExportacion(fechaONulo(hallazgo.fechaCompromiso)),
    String(hallazgo.porcentajeAvance),
    String(hallazgo.cantidadReprogramaciones),
  ];
}

export const ENCABEZADO_EXPORTACION = [
  'Código',
  'Informe',
  'Origen',
  'Título',
  'Riesgo',
  'Área responsable',
  'Estado',
  'Alerta',
  'Fecha compromiso',
  'Avance (%)',
  'Reprogramaciones',
];
