import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  PERMISOS_POR_ROL,
  describirMeses,
  esquemaCambiosDeActividad,
  normalizarMeses,
  type ConsultaSolicitudesCambio,
  type EntradaCrearSolicitudCambio,
  type RespuestaCrearSolicitudCambio,
  type RespuestaSolicitudCambio,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';
import { ActividadesServicio, type ActividadConHoras } from './actividades.servicio.js';
import { HistorialPlanServicio } from './historial-plan.servicio.js';
import { comoEstadoPlan, comoTipoSolicitud } from './planes.datos.js';
import { PlanesRepositorio } from './planes.repositorio.js';

type Transaccion = Prisma.TransactionClient;

/** Estados de una actividad que ya no admiten cambios: se ejecutó o se canceló. */
const ESTADOS_CERRADOS = new Set(['ejecutada', 'cancelada']);

/** Quién resuelve las solicitudes también las aplica de inmediato cuando es quien las pide (F-03, paso 5). */
const resuelveCambios = (actor: Actor): boolean =>
  PERMISOS_POR_ROL[actor.rolBase].has('plan.resolver_cambio');

/** El texto de una solicitud para el historial: qué se pide, en pocas palabras. */
function resumenDeSolicitud(
  entrada: EntradaCrearSolicitudCambio,
  meses?: readonly number[],
): string {
  switch (entrada.tipo) {
    case 'agregar':
      return `Agregar «${entrada.datos.nombre}» · ${describirMeses(entrada.datos.meses)}`;
    case 'modificar':
      return `Modificar: ${Object.keys(entrada.datos).join(', ')}`;
    case 'reprogramar':
      return `Reprogramar a ${describirMeses(meses ?? [entrada.datos.mesDestino])}`;
    case 'cancelar':
      return 'Cancelar la actividad';
  }
}

/**
 * Cambios a un plan aprobado o enviado (RF-18, F-03). Agregar, modificar, reprogramar o cancelar una
 * actividad genera una solicitud con motivo obligatorio, que la Jefatura aprueba o rechaza; si la pide la
 * propia Jefatura se aplica en el mismo acto. Mientras está pendiente, el alta no suma horas ni cubre
 * riesgos y las demás solicitudes sobre la misma actividad se rechazan (`CAMBIO_PENDIENTE`). Nadie
 * aprueba su propia solicitud (AGENTS regla 3). Todo queda en el historial con el motivo y el
 * solicitante.
 */
@Injectable()
export class SolicitudesCambioServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisos: AvisosServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly actividades: ActividadesServicio,
    private readonly planes: PlanesRepositorio,
  ) {}

  // ───────────── Consulta ─────────────

  async listar(
    actor: Actor,
    anio: number,
    consulta: ConsultaSolicitudesCambio,
  ): Promise<RespuestaSolicitudCambio[]> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const solicitudes = await this.prisma.solicitudCambioPlan.findMany({
      where: { planId: plan.id, ...(consulta.estado ? { estado: consulta.estado } : {}) },
      include: { actividad: { select: { codigo: true, nombre: true } } },
      orderBy: { solicitadoEn: 'desc' },
    });
    const ids = [
      ...new Set(
        solicitudes.flatMap((s) => [s.solicitadoPor, ...(s.resueltoPor ? [s.resueltoPor] : [])]),
      ),
    ];
    const usuarios =
      ids.length === 0
        ? []
        : await this.prisma.usuario.findMany({
            where: { id: { in: ids } },
            select: { id: true, nombreCompleto: true },
          });
    const nombres = new Map(usuarios.map((u) => [u.id, u.nombreCompleto]));
    return solicitudes.map((solicitud) => ({
      id: solicitud.id,
      tipo: comoTipoSolicitud(solicitud.tipo),
      estado: comoEstadoSolicitud(solicitud.estado),
      actividadId: solicitud.actividadId,
      codigoActividad: solicitud.actividad?.codigo ?? null,
      nombreActividad: solicitud.actividad?.nombre ?? null,
      datos: soloObjeto(solicitud.datos),
      motivo: solicitud.motivo,
      solicitadoPor: nombres.get(solicitud.solicitadoPor) ?? '',
      solicitadoEn: solicitud.solicitadoEn.toISOString(),
      resueltoPor: solicitud.resueltoPor ? (nombres.get(solicitud.resueltoPor) ?? '') : null,
      resueltoEn: solicitud.resueltoEn ? solicitud.resueltoEn.toISOString() : null,
      motivoRechazo: solicitud.motivoRechazo,
    }));
  }

  // ───────────── Pedir un cambio ─────────────

  async crear(
    anio: number,
    entrada: EntradaCrearSolicitudCambio,
    actor: Actor,
  ): Promise<RespuestaCrearSolicitudCambio> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await this.planBloqueado(tx, anio);
      const inmediata = resuelveCambios(actor);
      const ahora = new Date();
      const estado = inmediata ? 'aplicada' : 'pendiente';
      const motivo = entrada.motivo;

      // Se validan los datos antes de guardar nada, para rechazar la solicitud mal formada desde que se pide.
      const actividad =
        entrada.tipo === 'agregar'
          ? undefined
          : await this.actividadModificable(tx, plan.id, entrada.actividadId);
      let preparada: Awaited<ReturnType<ActividadesServicio['prepararModificacion']>> | undefined;
      let mesesNuevos: number[] | undefined;
      let estadoNuevo: string | undefined;
      if (actividad && entrada.tipo === 'modificar') {
        preparada = await this.actividades.prepararModificacion(
          tx,
          plan.id,
          actividad,
          entrada.datos,
        );
        if (preparada.diferencias.length === 0)
          throw new ErrorDeValidacion({ datos: 'SIN_CAMBIOS' });
      } else if (actividad && entrada.tipo === 'reprogramar') {
        mesesNuevos = this.mesesReprogramados(actividad.meses, entrada.datos.mesDestino);
        preparada = await this.actividades.prepararModificacion(tx, plan.id, actividad, {
          meses: mesesNuevos,
        });
        if (preparada.diferencias.length === 0)
          throw new ErrorDeValidacion({ mesDestino: 'SIN_CAMBIOS' });
        estadoNuevo = actividad.estado === 'planificada' ? 'reprogramada' : undefined;
      } else if (actividad && entrada.tipo === 'cancelar') {
        preparada = await this.actividades.prepararModificacion(tx, plan.id, actividad, {});
        estadoNuevo = 'cancelada';
      }

      const datos: Prisma.InputJsonObject =
        entrada.tipo === 'cancelar'
          ? {}
          : entrada.tipo === 'reprogramar'
            ? { mesDestino: entrada.datos.mesDestino, meses: mesesNuevos ?? [] }
            : (JSON.parse(JSON.stringify(entrada.datos)) as Prisma.InputJsonObject);
      const solicitud = await tx.solicitudCambioPlan.create({
        data: {
          planId: plan.id,
          tipo: entrada.tipo,
          actividadId: actividad?.id ?? null,
          datos,
          motivo,
          estado,
          solicitadoPor: actor.usuarioId,
          ...(inmediata ? { resueltoPor: actor.usuarioId, resueltoEn: ahora } : {}),
        },
      });
      const opciones = { faseBorrador: false, motivo, solicitudCambioId: solicitud.id };
      const resumen = resumenDeSolicitud(entrada, mesesNuevos);

      if (entrada.tipo === 'agregar') {
        const creada = await this.actividades.crearEnTransaccion(tx, plan, entrada.datos, actor, {
          ...opciones,
          noPlanificada: true,
          omitirHistorial: !inmediata,
          ...(inmediata ? {} : { pendienteDe: solicitud.id }),
        });
        await tx.solicitudCambioPlan.update({
          where: { id: solicitud.id },
          data: { actividadId: creada.id },
        });
        if (!inmediata) {
          await this.historialSolicitud(
            tx,
            actor,
            plan.id,
            'solicitud.creada',
            `Actividad ${creada.codigo}`,
            resumen,
            opciones,
          );
        }
      } else if (actividad && preparada) {
        if (inmediata) {
          await this.actividades.aplicarModificacion(
            tx,
            plan.id,
            actividad,
            preparada,
            actor,
            opciones,
            estadoNuevo,
          );
        } else {
          await tx.actividadPlan.update({
            where: { id: actividad.id },
            data: { solicitudPendienteId: solicitud.id },
          });
          await this.historialSolicitud(
            tx,
            actor,
            plan.id,
            'solicitud.creada',
            `Actividad ${actividad.codigo}`,
            resumen,
            opciones,
          );
        }
      }

      await this.bitacora.registrar(
        {
          accion: inmediata ? 'solicitud_cambio.aplicada' : 'solicitud_cambio.creada',
          entidad: 'solicitudes_cambio_plan',
          entidadId: solicitud.id,
          despues: { anio, tipo: entrada.tipo, motivo },
          actor,
        },
        tx,
      );
      if (!inmediata) {
        await this.avisos.avisarPorRegla(
          {
            regla: 'solicitud_aprobacion',
            para: { roles: ['jefatura_auditoria'] },
            detalle: `Solicitud de cambio al PAAR ${anio} (${entrada.tipo}). Motivo: ${motivo}`,
            enlace: {
              texto: 'Revisar la solicitud',
              ruta: `/paar/${anio}?solicitud=${solicitud.id}`,
            },
          },
          tx,
        );
      }
      return { id: solicitud.id, estado };
    });
  }

  // ───────────── Resolver ─────────────

  async aprobar(anio: number, id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.planBloqueado(tx, anio);
      const solicitud = await this.solicitudPendiente(tx, plan.id, id);
      if (solicitud.solicitadoPor === actor.usuarioId) {
        throw new ErrorProhibido(
          'VIOLACION_SEGREGACION',
          'Quien pide un cambio no puede aprobarlo',
        );
      }
      const solicitante = await tx.usuario.findUnique({
        where: { id: solicitud.solicitadoPor },
        select: { nombreCompleto: true },
      });
      const motivo = `${solicitud.motivo} (solicitado por ${solicitante?.nombreCompleto ?? 'otra persona'})`;
      const opciones = { faseBorrador: false, motivo, solicitudCambioId: solicitud.id };
      const tipo = comoTipoSolicitud(solicitud.tipo);
      if (!solicitud.actividadId)
        throw new ErrorNoEncontrado('La actividad de la solicitud no existe');
      const actividad = await this.actividades.buscar(tx, plan.id, solicitud.actividadId);

      // La actividad deja de estar pendiente antes de aplicar el cambio (sin subir su versión).
      await tx.actividadPlan.update({
        where: { id: actividad.id },
        data: { solicitudPendienteId: null },
      });

      if (tipo === 'agregar') {
        await this.historial.registrar(tx, actor, plan.id, [
          {
            accion: 'actividad.creada',
            objeto: `Actividad ${actividad.codigo}`,
            despues: `${actividad.nombre} · ${describirMeses(actividad.meses)}`,
            ...opciones,
          },
        ]);
      } else if (tipo === 'modificar') {
        const cambios = esquemaCambiosDeActividad.safeParse(solicitud.datos);
        if (!cambios.success) throw new ErrorDeValidacion({ datos: 'INVALIDO' });
        const preparada = await this.actividades.prepararModificacion(
          tx,
          plan.id,
          actividad,
          cambios.data,
        );
        await this.actividades.aplicarModificacion(
          tx,
          plan.id,
          actividad,
          preparada,
          actor,
          opciones,
        );
      } else if (tipo === 'reprogramar') {
        // Se recalcula con el mes destino pedido: no depende de cómo se guardaron los meses al pedirlo.
        const meses = this.mesesReprogramados(actividad.meses, mesDestinoDe(solicitud.datos));
        const preparada = await this.actividades.prepararModificacion(tx, plan.id, actividad, {
          meses,
        });
        await this.actividades.aplicarModificacion(
          tx,
          plan.id,
          actividad,
          preparada,
          actor,
          opciones,
          actividad.estado === 'planificada' ? 'reprogramada' : undefined,
        );
      } else {
        const preparada = await this.actividades.prepararModificacion(tx, plan.id, actividad, {});
        await this.actividades.aplicarModificacion(
          tx,
          plan.id,
          actividad,
          preparada,
          actor,
          opciones,
          'cancelada',
        );
      }

      await tx.solicitudCambioPlan.update({
        where: { id: solicitud.id },
        data: { estado: 'aplicada', resueltoPor: actor.usuarioId, resueltoEn: new Date() },
      });
      // H-N1: el aviso de esta solicitud ya no está pendiente.
      await this.avisos.marcarResuelto(`/paar/${anio}?solicitud=${solicitud.id}`, tx);
      await this.bitacora.registrar(
        {
          accion: 'solicitud_cambio.aprobada',
          entidad: 'solicitudes_cambio_plan',
          entidadId: solicitud.id,
          despues: { anio, tipo },
          actor,
        },
        tx,
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Su solicitud de cambio al PAAR ${anio} fue aprobada`,
          parrafos: [`Se aplicó el cambio que pidió al PAAR ${anio}. Motivo: ${solicitud.motivo}`],
          para: { usuarioIds: [solicitud.solicitadoPor] },
          enlace: { texto: 'Ver el plan', ruta: `/paar/${anio}` },
        },
        tx,
      );
    });
  }

  async rechazar(anio: number, id: string, motivoRechazo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.planBloqueado(tx, anio);
      const solicitud = await this.solicitudPendiente(tx, plan.id, id);
      const tipo = comoTipoSolicitud(solicitud.tipo);
      const actividad = solicitud.actividadId
        ? await this.actividades.buscar(tx, plan.id, solicitud.actividadId)
        : undefined;
      if (actividad) {
        await tx.actividadPlan.update({
          where: { id: actividad.id },
          data: {
            solicitudPendienteId: null,
            // Un alta rechazada no llega a existir en el plan: la actividad se da de baja.
            ...(tipo === 'agregar' ? { eliminadoEn: new Date() } : {}),
          },
        });
      }
      await tx.solicitudCambioPlan.update({
        where: { id: solicitud.id },
        data: {
          estado: 'rechazada',
          resueltoPor: actor.usuarioId,
          resueltoEn: new Date(),
          motivoRechazo,
        },
      });
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'solicitud.rechazada',
          objeto: actividad ? `Actividad ${actividad.codigo}` : 'Solicitud de cambio',
          despues: 'Solicitud rechazada',
          motivo: motivoRechazo,
          faseBorrador: false,
          solicitudCambioId: solicitud.id,
        },
      ]);
      // H-N1: el aviso de esta solicitud ya no está pendiente.
      await this.avisos.marcarResuelto(`/paar/${anio}?solicitud=${solicitud.id}`, tx);
      await this.bitacora.registrar(
        {
          accion: 'solicitud_cambio.rechazada',
          entidad: 'solicitudes_cambio_plan',
          entidadId: solicitud.id,
          despues: { anio, tipo, motivoRechazo },
          actor,
        },
        tx,
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Su solicitud de cambio al PAAR ${anio} fue rechazada`,
          parrafos: [`Motivo del rechazo: ${motivoRechazo}`],
          para: { usuarioIds: [solicitud.solicitadoPor] },
          enlace: { texto: 'Ver el plan', ruta: `/paar/${anio}` },
        },
        tx,
      );
    });
  }

  // ───────────── Apoyo ─────────────

  /** El plan debe estar aprobado o enviado: en borrador se edita directamente. */
  private async planBloqueado(tx: Transaccion, anio: number) {
    const plan = await tx.planAuditoria.findFirst({ where: { anio, eliminadoEn: null } });
    if (!plan) throw new ErrorNoEncontrado('El plan no existe');
    const estado = comoEstadoPlan(plan.estado);
    if (estado === 'borrador') {
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'El plan está en borrador: se edita directamente, sin solicitudes',
        { estadoActual: estado },
      );
    }
    return plan;
  }

  private async solicitudPendiente(tx: Transaccion, planId: string, id: string) {
    const solicitud = await tx.solicitudCambioPlan.findFirst({ where: { id, planId } });
    if (!solicitud) throw new ErrorNoEncontrado('La solicitud no existe');
    if (solicitud.estado !== 'pendiente') {
      throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'La solicitud ya se resolvió', {
        estadoActual: solicitud.estado,
      });
    }
    return solicitud;
  }

  /** Una actividad que existe, no está cerrada y no tiene otro cambio esperando respuesta. */
  private async actividadModificable(
    tx: Transaccion,
    planId: string,
    id: string,
  ): Promise<ActividadConHoras> {
    const actividad = await this.actividades.buscar(tx, planId, id);
    if (ESTADOS_CERRADOS.has(actividad.estado)) {
      throw new ErrorDeNegocio('ACTIVIDAD_CERRADA', 'La actividad ya se ejecutó o se canceló', {
        estado: actividad.estado,
      });
    }
    if (actividad.solicitudPendienteId) {
      throw new ErrorDeNegocio('CAMBIO_PENDIENTE', 'La actividad ya tiene un cambio por aprobar', {
        solicitudId: actividad.solicitudPendienteId,
      });
    }
    return actividad;
  }

  /**
   * Mueve la actividad para que empiece en `mesDestino` conservando la separación entre sus meses
   * (marzo–mayo a junio da junio–agosto). No se pasa de diciembre: eso sería otro año.
   */
  private mesesReprogramados(meses: readonly number[], mesDestino: number): number[] {
    const ordenados = normalizarMeses(meses);
    const primero = ordenados[0];
    if (primero === undefined) throw new ErrorDeValidacion({ mesDestino: 'SIN_MESES' });
    const desplazamiento = mesDestino - primero;
    const movidos = ordenados.map((mes) => mes + desplazamiento);
    if (movidos.some((mes) => mes > 12))
      throw new ErrorDeValidacion({ mesDestino: 'VALOR_MUY_ALTO' });
    return movidos;
  }

  private async historialSolicitud(
    tx: Transaccion,
    actor: Actor,
    planId: string,
    accion: string,
    objeto: string,
    despues: string,
    opciones: { faseBorrador: boolean; motivo: string; solicitudCambioId: string },
  ): Promise<void> {
    await this.historial.registrar(tx, actor, planId, [{ accion, objeto, despues, ...opciones }]);
  }
}

function comoEstadoSolicitud(estado: string): RespuestaSolicitudCambio['estado'] {
  switch (estado) {
    case 'pendiente':
    case 'aprobada':
    case 'rechazada':
    case 'aplicada':
      return estado;
    default:
      throw new Error(`Estado de solicitud desconocido: ${estado}`);
  }
}

/** El JSON de `datos` como objeto; cualquier otra cosa se entrega vacía. */
function soloObjeto(valor: Prisma.JsonValue): Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? { ...valor } : {};
}

function mesDestinoDe(valor: Prisma.JsonValue): number {
  const crudo = soloObjeto(valor).mesDestino;
  if (typeof crudo !== 'number') throw new ErrorDeValidacion({ datos: 'INVALIDO' });
  return crudo;
}
