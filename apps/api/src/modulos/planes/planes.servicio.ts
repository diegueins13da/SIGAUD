/* eslint-disable security/detect-object-injection -- las claves salen de listas fijas de campos del propio código */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type PlanAuditoria } from '@prisma/client';
import {
  evaluarCobertura,
  type EntradaActualizarPlan,
  type EntradaCapacidadPlan,
  type EntradaCrearPlan,
  type EntradaHorasAdicionales,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { fechaDeNegocio } from '../../comun/fechas.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
  conflictoDeVersion,
} from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  envioFueraDePlazo,
  fechaLimiteDeEnvio,
  puedeAnularse,
  puedeAprobarse,
  puedeEditarse,
  puedeEliminarse,
  puedeRegistrarseEnvio,
} from '../../dominio/plan.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoPlanServicio } from './aviso-plan.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import {
  HistorialPlanServicio,
  textoHistorial,
  type EntradaHistorialPlan,
} from './historial-plan.servicio.js';
import {
  aUnidadDeRiesgo,
  cargarActividadesVigentes,
  cargarMetodologia,
  comoEstadoPlan,
  ACTIVIDAD_VIGENTE,
} from './planes.datos.js';
import { lanzarRechazoPlan } from './planes.errores.js';

type Transaccion = Prisma.TransactionClient;

const ETIQUETAS_CAPACIDAD: Record<keyof EntradaCapacidadPlan, string> = {
  personas: 'Personas',
  diasLaborables: 'Días laborables',
  horasPorDia: 'Horas por día',
  horasCapacitacion: 'Horas de capacitación por persona',
  porcentajeAdministracion: '% de administración',
  porcentajeReserva: '% de reserva',
};

/** Supuestos con los que nace el primer plan de una cooperativa; se editan en el plan (RF-16). */
export const CAPACIDAD_INICIAL: Omit<EntradaCapacidadPlan, 'personas'> = {
  diasLaborables: 240,
  horasPorDia: 8,
  horasCapacitacion: 40,
  porcentajeAdministracion: 10,
  porcentajeReserva: 10,
};

const TIEMPO_MAXIMO_TRANSACCION_MS = 60_000;

function textoContexto(contexto: unknown): string {
  if (!Array.isArray(contexto)) return textoHistorial(contexto);
  return contexto
    .map((par) => {
      const { etiqueta, valor } = par as { etiqueta?: unknown; valor?: unknown };
      return `${textoHistorial(etiqueta)}: ${textoHistorial(valor)}`;
    })
    .join(' · ');
}

/** Pares «etiqueta: valor» del contexto de un plan nuevo, a partir de los datos de la cooperativa (RF-10). */
export function contextoDeOrganizacion(organizacion: {
  segmento: string | null;
  referenciaActivos: string | null;
  referenciaCartera: string | null;
  referenciaMorosidad: string | null;
  referenciaSocios: string | null;
  referenciaAgencias: string | null;
}): { etiqueta: string; valor: string }[] {
  const pares: [string, string | null][] = [
    ['Segmento', organizacion.segmento],
    ['Activos', organizacion.referenciaActivos],
    ['Cartera', organizacion.referenciaCartera],
    ['Morosidad', organizacion.referenciaMorosidad],
    ['Socios', organizacion.referenciaSocios],
    ['Agencias', organizacion.referenciaAgencias],
  ];
  return pares.flatMap(([etiqueta, valor]) => (valor ? [{ etiqueta, valor }] : []));
}

/**
 * Casos de uso del PAAR (Hito 4, entrega 1): crear, editar el contexto y la capacidad, eliminar el
 * borrador, aprobar con acta, anular la aprobación y registrar el envío. Cada uno corre en una
 * transacción que escribe el cambio, el historial del plan y la bitácora (07 §3.3). Las reglas de
 * negocio viven en `dominio/plan.ts`; aquí solo se aplican.
 */
@Injectable()
export class PlanesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly avisosPlan: AvisoPlanServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  // ───────────── Crear ─────────────

  async crear(entrada: EntradaCrearPlan, actor: Actor): Promise<{ anio: number }> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          if (
            await tx.planAuditoria.findFirst({ where: { anio: entrada.anio, eliminadoEn: null } })
          ) {
            throw new ErrorDeNegocio(
              'PLAN_ANIO_EXISTE',
              `Ya existe un plan para ${String(entrada.anio)}`,
            );
          }
          const origen =
            entrada.origen === 'copia'
              ? await this.copiarDe(tx, entrada, actor)
              : await this.crearEnBlanco(tx, entrada, actor);
          return { anio: origen };
        },
        { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
      );
    } catch (error) {
      // Dos personas crearon el mismo año a la vez: el índice único parcial lo detiene.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorDeNegocio(
          'PLAN_ANIO_EXISTE',
          `Ya existe un plan para ${String(entrada.anio)}`,
        );
      }
      throw error;
    }
  }

  /** Plan en blanco: conserva la matriz de riesgos y los supuestos del último plan (RF-10). */
  private async crearEnBlanco(
    tx: Transaccion,
    entrada: EntradaCrearPlan,
    actor: Actor,
  ): Promise<number> {
    const [organizacion, ultimo, equipoActivo] = await Promise.all([
      tx.organizacion.findUniqueOrThrow({ where: { id: 1 } }),
      tx.planAuditoria.findFirst({
        where: { eliminadoEn: null },
        orderBy: { anio: 'desc' },
        include: { capacidad: true, unidades: true },
      }),
      tx.integranteEquipoAuditoria.count({ where: { activo: true } }),
    ]);

    const plan = await tx.planAuditoria.create({
      data: {
        anio: entrada.anio,
        estado: 'borrador',
        origen: 'en_blanco',
        contexto: contextoDeOrganizacion(organizacion),
        creadoPor: actor.usuarioId,
      },
    });
    const capacidad = ultimo?.capacidad ?? { personas: equipoActivo, ...CAPACIDAD_INICIAL };
    await tx.capacidadPlan.create({
      data: {
        planId: plan.id,
        personas: capacidad.personas,
        diasLaborables: capacidad.diasLaborables,
        horasPorDia: capacidad.horasPorDia,
        horasCapacitacion: capacidad.horasCapacitacion,
        porcentajeAdministracion: capacidad.porcentajeAdministracion,
        porcentajeReserva: capacidad.porcentajeReserva,
      },
    });
    if (ultimo && ultimo.unidades.length > 0) {
      await tx.unidadAuditable.createMany({
        data: ultimo.unidades.map((unidad) => this.unidadParaCopiar(unidad, plan.id)),
      });
    }

    const detalle = ultimo
      ? `en blanco, con la matriz del plan ${String(ultimo.anio)} (${String(ultimo.unidades.length)} unidades)`
      : 'en blanco';
    await this.registrarCreacion(tx, actor, plan, detalle);
    return plan.anio;
  }

  /** Copia de un plan anterior: matriz, supuestos, objetivos y trabajos; las solicitudes de la dirección no se repiten. */
  private async copiarDe(
    tx: Transaccion,
    entrada: EntradaCrearPlan,
    actor: Actor,
  ): Promise<number> {
    const anioOrigen = entrada.copiarDesdeAnio;
    if (anioOrigen === undefined) throw new ErrorDeValidacion({ copiarDesdeAnio: 'REQUERIDO' });
    const origen = await tx.planAuditoria.findFirst({
      where: { anio: anioOrigen, eliminadoEn: null },
      include: {
        capacidad: true,
        unidades: true,
        horasAdicionales: true,
        actividades: {
          where: {
            ...ACTIVIDAD_VIGENTE,
            tipo: { not: 'solicitud_direccion' },
          },
          include: { horas: true },
        },
      },
    });
    if (!origen) throw new ErrorNoEncontrado('El plan que se quiere copiar no existe');

    const plan = await tx.planAuditoria.create({
      data: {
        anio: entrada.anio,
        estado: 'borrador',
        origen: `copia:${String(origen.anio)}`,
        contexto: origen.contexto ?? [],
        objetivos: origen.objetivos,
        brechas: origen.brechas,
        creadoPor: actor.usuarioId,
      },
    });
    if (origen.capacidad) {
      const c = origen.capacidad;
      await tx.capacidadPlan.create({
        data: {
          planId: plan.id,
          personas: c.personas,
          diasLaborables: c.diasLaborables,
          horasPorDia: c.horasPorDia,
          horasCapacitacion: c.horasCapacitacion,
          porcentajeAdministracion: c.porcentajeAdministracion,
          porcentajeReserva: c.porcentajeReserva,
        },
      });
    }
    if (origen.unidades.length > 0) {
      await tx.unidadAuditable.createMany({
        data: origen.unidades.map((unidad) => this.unidadParaCopiar(unidad, plan.id)),
      });
    }
    if (origen.horasAdicionales.length > 0) {
      await tx.horasAdicionalesPlan.createMany({
        data: origen.horasAdicionales.map((horas) => ({
          planId: plan.id,
          integranteId: horas.integranteId,
          horasSeguimiento: horas.horasSeguimiento,
          horasInformes: horas.horasInformes,
        })),
      });
    }
    for (const actividad of origen.actividades) {
      const copia = await tx.actividadPlan.create({
        data: {
          planId: plan.id,
          codigoUnidad: actividad.codigoUnidad,
          codigo: actividad.codigo,
          nombre: actividad.nombre,
          objetivo: actividad.objetivo,
          tipo: actividad.tipo,
          meses: actividad.meses,
          textoPeriodo: actividad.textoPeriodo,
          solicitadaPor: actividad.solicitadaPor,
          fechaSolicitud: actividad.fechaSolicitud,
          actividadNormativaId: actividad.actividadNormativaId,
        },
      });
      if (actividad.horas.length > 0) {
        await tx.horasActividad.createMany({
          data: actividad.horas.map((horas) => ({
            actividadId: copia.id,
            integranteId: horas.integranteId,
            horas: horas.horas,
          })),
        });
      }
    }

    await this.registrarCreacion(
      tx,
      actor,
      plan,
      `copia del plan ${String(origen.anio)} (${String(origen.unidades.length)} unidades, ${String(origen.actividades.length)} actividades)`,
    );
    return plan.anio;
  }

  /** La justificación de «sin trabajo» es de cada año: no se arrastra a un plan nuevo. */
  private unidadParaCopiar(
    unidad: Prisma.UnidadAuditableGetPayload<object>,
    planId: string,
  ): Prisma.UnidadAuditableCreateManyInput {
    return {
      planId,
      codigo: unidad.codigo,
      nombre: unidad.nombre,
      duenoProceso: unidad.duenoProceso,
      normativa: unidad.normativa,
      impacto: unidad.impacto,
      probabilidad: unidad.probabilidad,
      ultimaAuditoria: unidad.ultimaAuditoria,
      esNormativa: unidad.esNormativa,
      justificacion: unidad.justificacion,
      justificacionSinTrabajo: '',
    };
  }

  private async registrarCreacion(
    tx: Transaccion,
    actor: Actor,
    plan: PlanAuditoria,
    detalle: string,
  ): Promise<void> {
    await this.historial.registrar(tx, actor, plan.id, [
      {
        accion: 'plan.creado',
        objeto: 'Plan',
        despues: `Borrador (${detalle})`,
        faseBorrador: true,
      },
    ]);
    await this.bitacora.registrar(
      {
        accion: 'plan.creado',
        entidad: 'planes_auditoria',
        entidadId: plan.id,
        despues: { anio: plan.anio, origen: plan.origen },
        actor,
      },
      tx,
    );
  }

  // ───────────── Editar contexto, objetivos, brechas y capacidad ─────────────

  async actualizar(
    anio: number,
    { version, ...cambios }: EntradaActualizarPlan,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      const rechazo = puedeEditarse(comoEstadoPlan(plan.estado));
      if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);

      const resultado = await tx.planAuditoria.updateMany({
        where: { id: plan.id, version },
        data: {
          ...(cambios.contexto !== undefined ? { contexto: cambios.contexto } : {}),
          ...(cambios.objetivos !== undefined ? { objetivos: cambios.objetivos } : {}),
          ...(cambios.brechas !== undefined ? { brechas: cambios.brechas } : {}),
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (resultado.count === 0) throw conflictoDeVersion(plan.version);

      const entradas: EntradaHistorialPlan[] = [];
      if (cambios.contexto !== undefined) {
        entradas.push({
          accion: 'plan.modificado',
          objeto: 'Contexto',
          antes: textoContexto(plan.contexto),
          despues: textoContexto(cambios.contexto),
          faseBorrador: true,
        });
      }
      if (cambios.objetivos !== undefined) {
        entradas.push({
          accion: 'plan.modificado',
          objeto: 'Objetivos',
          antes: textoHistorial(plan.objetivos),
          despues: textoHistorial(cambios.objetivos),
          faseBorrador: true,
        });
      }
      if (cambios.brechas !== undefined) {
        entradas.push({
          accion: 'plan.modificado',
          objeto: 'Brechas y riesgo aceptado',
          antes: textoHistorial(plan.brechas),
          despues: textoHistorial(cambios.brechas),
          faseBorrador: true,
        });
      }
      if (cambios.capacidad) {
        entradas.push(...(await this.guardarCapacidad(tx, plan.id, cambios.capacidad)));
      }
      await this.historial.registrar(tx, actor, plan.id, entradas);
      await this.bitacora.registrar(
        {
          accion: 'plan.actualizado',
          entidad: 'planes_auditoria',
          entidadId: plan.id,
          antes: Object.fromEntries(entradas.map((e) => [e.objeto, e.antes])),
          despues: Object.fromEntries(entradas.map((e) => [e.objeto, e.despues])),
          actor,
        },
        tx,
      );
    });
  }

  /** Guarda los supuestos y devuelve un renglón del historial por cada uno que cambió. */
  private async guardarCapacidad(
    tx: Transaccion,
    planId: string,
    nueva: EntradaCapacidadPlan,
  ): Promise<EntradaHistorialPlan[]> {
    const anterior = await tx.capacidadPlan.findUnique({ where: { planId } });
    await tx.capacidadPlan.upsert({
      where: { planId },
      create: { planId, ...nueva },
      update: nueva,
    });
    return (Object.keys(ETIQUETAS_CAPACIDAD) as (keyof EntradaCapacidadPlan)[])
      .filter((campo) => anterior?.[campo] !== nueva[campo])
      .map((campo) => ({
        accion: 'plan.modificado',
        objeto: `Capacidad · ${ETIQUETAS_CAPACIDAD[campo]}`,
        antes: textoHistorial(anterior?.[campo]),
        despues: textoHistorial(nueva[campo]),
        faseBorrador: true,
      }));
  }

  // ───────────── Horas de seguimiento e informes ─────────────

  async guardarHorasAdicionales(
    anio: number,
    horas: EntradaHorasAdicionales,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      const rechazo = puedeEditarse(comoEstadoPlan(plan.estado));
      if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);

      const ids = horas.map((fila) => fila.integranteId);
      if (new Set(ids).size !== ids.length) {
        throw new ErrorDeValidacion({ integranteId: 'REPETIDO' });
      }
      const integrantes = await tx.integranteEquipoAuditoria.findMany({
        where: { id: { in: ids } },
      });
      if (integrantes.length !== ids.length) {
        throw new ErrorDeValidacion({ integranteId: 'NO_EXISTE' });
      }
      const previas = await tx.horasAdicionalesPlan.findMany({ where: { planId: plan.id } });

      const entradas: EntradaHistorialPlan[] = [];
      for (const fila of horas) {
        const codigo = integrantes.find((i) => i.id === fila.integranteId)?.codigo ?? '';
        const previa = previas.find((p) => p.integranteId === fila.integranteId);
        await tx.horasAdicionalesPlan.upsert({
          where: { planId_integranteId: { planId: plan.id, integranteId: fila.integranteId } },
          create: {
            planId: plan.id,
            integranteId: fila.integranteId,
            horasSeguimiento: fila.horasSeguimiento,
            horasInformes: fila.horasInformes,
          },
          update: { horasSeguimiento: fila.horasSeguimiento, horasInformes: fila.horasInformes },
        });
        for (const [campo, etiqueta] of [
          ['horasSeguimiento', 'Horas de seguimiento'],
          ['horasInformes', 'Horas de informes'],
        ] as const) {
          if ((previa?.[campo] ?? 0) !== fila[campo]) {
            entradas.push({
              accion: 'plan.modificado',
              objeto: `${etiqueta} · ${codigo}`,
              antes: textoHistorial(previa?.[campo] ?? 0),
              despues: textoHistorial(fila[campo]),
              faseBorrador: true,
            });
          }
        }
      }
      await this.historial.registrar(tx, actor, plan.id, entradas);
      if (entradas.length > 0) {
        await this.bitacora.registrar(
          {
            accion: 'plan.horas_adicionales_actualizadas',
            entidad: 'planes_auditoria',
            entidadId: plan.id,
            antes: Object.fromEntries(entradas.map((e) => [e.objeto, e.antes])),
            despues: Object.fromEntries(entradas.map((e) => [e.objeto, e.despues])),
            actor,
          },
          tx,
        );
      }
    });
  }

  // ───────────── Eliminar ─────────────

  async eliminar(anio: number, motivo: string | undefined, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      const rechazo = puedeEliminarse(comoEstadoPlan(plan.estado));
      if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);

      // Borrado lógico: el año queda libre para crear otro plan (índice único parcial).
      await tx.planAuditoria.update({
        where: { id: plan.id },
        data: { eliminadoEn: this.reloj.ahora(), actualizadoPor: actor.usuarioId },
      });
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'plan.eliminado',
          objeto: 'Plan',
          antes: 'Borrador',
          despues: 'Eliminado',
          motivo: motivo ?? null,
          faseBorrador: true,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'plan.eliminado',
          entidad: 'planes_auditoria',
          entidadId: plan.id,
          antes: { anio: plan.anio, estado: plan.estado },
          despues: { eliminado: true, motivo: motivo ?? null },
          actor,
        },
        tx,
      );
    });
  }

  // ───────────── Aprobar, anular y registrar el envío ─────────────

  /**
   * Aprueba el plan con el número de acta del órgano aprobador (F-01). Exige actividades y que toda
   * unidad de los niveles de riesgo obligatorios tenga actividad o una justificación escrita; esas
   * justificaciones quedan en el historial junto con la aprobación (RF-25, CA-01.6).
   */
  async aprobar(anio: number, acta: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      const [metodologia, unidades, actividades] = await Promise.all([
        cargarMetodologia(tx),
        tx.unidadAuditable.findMany({ where: { planId: plan.id } }),
        cargarActividadesVigentes(tx, plan.id),
      ]);
      const cobertura = evaluarCobertura(
        unidades.map(aUnidadDeRiesgo),
        actividades,
        metodologia.niveles,
        metodologia.nivelesObligatorios,
      );
      const rechazo = puedeAprobarse({
        estado: comoEstadoPlan(plan.estado),
        acta,
        cantidadActividades: actividades.length,
        cobertura,
      });
      if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);

      const ahora = this.reloj.ahora();
      const actaLimpia = acta.trim();
      const resultado = await tx.planAuditoria.updateMany({
        where: { id: plan.id, estado: 'borrador' },
        data: {
          estado: 'aprobado',
          numeroActaAprobacion: actaLimpia,
          aprobadoEn: ahora,
          aprobadoPor: actor.usuarioId,
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (resultado.count === 0) throw conflictoDeVersion(plan.version);

      const justificadas = cobertura.sinActividad.filter(
        (unidad) => unidad.justificacionSinTrabajo !== '',
      );
      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'plan.aprobado',
          objeto: 'Estado',
          antes: 'Borrador',
          despues: `Aprobado (acta ${actaLimpia})`,
          faseBorrador: false,
        },
        ...justificadas.map((unidad): EntradaHistorialPlan => ({
          accion: 'plan.cobertura_justificada',
          objeto: `Unidad ${unidad.codigo} · ${unidad.nivel ?? 'sin nivel'} (${String(unidad.puntaje)} puntos) sin trabajo`,
          despues: unidad.justificacionSinTrabajo,
          faseBorrador: false,
        })),
      ]);
      await this.bitacora.registrar(
        {
          accion: 'plan.aprobado',
          entidad: 'planes_auditoria',
          entidadId: plan.id,
          antes: { estado: 'borrador' },
          despues: {
            estado: 'aprobado',
            acta: actaLimpia,
            unidadesJustificadasSinTrabajo: justificadas.map((unidad) => unidad.codigo),
          },
          actor,
        },
        tx,
      );
      await this.avisosPlan.planAprobado(
        tx,
        { id: plan.id, anio: plan.anio, acta: actaLimpia },
        actor,
      );
    });
  }

  async anularAprobacion(anio: number, motivo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      const rechazo = puedeAnularse(comoEstadoPlan(plan.estado), motivo);
      if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);

      const resultado = await tx.planAuditoria.updateMany({
        where: { id: plan.id, estado: 'aprobado' },
        data: {
          estado: 'borrador',
          numeroActaAprobacion: null,
          aprobadoEn: null,
          aprobadoPor: null,
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (resultado.count === 0) throw conflictoDeVersion(plan.version);
      await this.cerrarSolicitudesPendientes(tx, actor, plan.id, plan.anio);

      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'plan.aprobacion_anulada',
          objeto: 'Estado',
          antes: `Aprobado (acta ${plan.numeroActaAprobacion ?? '—'})`,
          despues: 'Borrador',
          motivo: motivo.trim(),
          faseBorrador: false,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'plan.aprobacion_anulada',
          entidad: 'planes_auditoria',
          entidadId: plan.id,
          antes: { estado: 'aprobado', acta: plan.numeroActaAprobacion },
          despues: { estado: 'borrador', motivo: motivo.trim() },
          actor,
        },
        tx,
      );
      await this.avisosPlan.planAnulado(tx, { anio: plan.anio }, motivo, actor);
    });
  }

  /**
   * Al volver a borrador, las solicitudes de cambio que seguían esperando respuesta ya no tienen sentido:
   * se rechazan con ese motivo, las altas pendientes se dan de baja y las demás actividades quedan libres.
   */
  private async cerrarSolicitudesPendientes(
    tx: Prisma.TransactionClient,
    actor: Actor,
    planId: string,
    anio: number,
  ): Promise<void> {
    const pendientes = await tx.solicitudCambioPlan.findMany({
      where: { planId, estado: 'pendiente' },
    });
    if (pendientes.length === 0) return;
    const ahora = new Date();
    for (const solicitud of pendientes) {
      await tx.solicitudCambioPlan.update({
        where: { id: solicitud.id },
        data: {
          estado: 'rechazada',
          resueltoPor: actor.usuarioId,
          resueltoEn: ahora,
          motivoRechazo: 'Se anuló la aprobación del plan',
        },
      });
      if (solicitud.actividadId) {
        await tx.actividadPlan.update({
          where: { id: solicitud.actividadId },
          data: {
            solicitudPendienteId: null,
            ...(solicitud.tipo === 'agregar' ? { eliminadoEn: ahora } : {}),
          },
        });
      }
      await this.avisosPlan.solicitudRechazadaPorAnulacion(
        tx,
        anio,
        solicitud.solicitadoPor,
        actor,
      );
    }
    await this.historial.registrar(
      tx,
      actor,
      planId,
      pendientes.map((solicitud) => ({
        accion: 'solicitud.rechazada',
        objeto: 'Solicitud de cambio',
        despues: 'Rechazada al anular la aprobación del plan',
        motivo: solicitud.motivo,
        faseBorrador: false,
        solicitudCambioId: solicitud.id,
      })),
    );
  }

  /** Registra el envío al ente de control. Si pasó la fecha límite configurada, lo avisa pero lo registra. */
  async registrarEnvio(
    anio: number,
    enviadoEl: string,
    actor: Actor,
  ): Promise<{ fueraDePlazo: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      const fecha = new Date(`${enviadoEl}T00:00:00.000Z`);
      const hoy = fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria);
      const rechazo = puedeRegistrarseEnvio(comoEstadoPlan(plan.estado), fecha, hoy);
      if (!rechazo.permitido) lanzarRechazoPlan(rechazo.rechazo);

      const resultado = await tx.planAuditoria.updateMany({
        where: { id: plan.id, estado: 'aprobado' },
        data: {
          estado: 'enviado',
          enviadoEn: fecha,
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (resultado.count === 0) throw conflictoDeVersion(plan.version);

      const configuracion = await tx.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } });
      const limite = fechaLimiteDeEnvio(plan.anio, configuracion.fechaLimiteEnvio);
      const fueraDePlazo = envioFueraDePlazo(fecha, limite);

      await this.historial.registrar(tx, actor, plan.id, [
        {
          accion: 'plan.enviado',
          objeto: 'Estado',
          antes: 'Aprobado',
          despues: `Enviado al ente de control el ${enviadoEl}${fueraDePlazo ? ' (fuera de la fecha límite)' : ''}`,
          faseBorrador: false,
        },
      ]);
      await this.bitacora.registrar(
        {
          accion: 'plan.enviado',
          entidad: 'planes_auditoria',
          entidadId: plan.id,
          antes: { estado: 'aprobado' },
          despues: { estado: 'enviado', enviadoEl, fueraDePlazo },
          actor,
        },
        tx,
      );
      await this.avisosPlan.planEnviado(tx, { anio: plan.anio }, enviadoEl, fueraDePlazo, actor);
      return { fueraDePlazo };
    });
  }

  /** Avisa a la Jefatura que el borrador del PAAR está listo para su revisión (F-01, paso 6). Solo en borrador. */
  async avisarListo(anio: number, actor: Actor): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const plan = await this.buscarVigente(tx, anio);
      if (plan.estado !== 'borrador') {
        throw new ErrorDeConflicto('TRANSICION_INVALIDA', `El plan está en estado ${plan.estado}`, {
          estadoActual: plan.estado,
        });
      }
      await this.avisosPlan.planListoParaRevision(tx, { anio: plan.anio }, actor);
    });
  }

  // ───────────── Apoyo ─────────────

  private async buscarVigente(tx: Transaccion, anio: number): Promise<PlanAuditoria> {
    const plan = await tx.planAuditoria.findFirst({ where: { anio, eliminadoEn: null } });
    if (!plan) throw new ErrorNoEncontrado('El plan no existe');
    return plan;
  }
}
