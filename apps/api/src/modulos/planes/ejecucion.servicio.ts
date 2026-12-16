import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  PERMISOS_POR_ROL,
  type EntradaCerrarActividad,
  type EntradaIniciarActividad,
  type RespuestaCargoNotificable,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import {
  estadoTrasIniciar,
  puedeAprobarsePrograma,
  puedeCerrarse,
  puedeDevolverseProgramaPor,
  puedeIniciarse,
  puedeReabrirse,
  puedeRevertirseInicio,
  type RechazoEjecucion,
  type ResultadoEjecucion,
} from '../../dominio/ejecucion.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { AvisoPlanServicio } from './aviso-plan.servicio.js';
import { HistorialPlanServicio, type EntradaHistorialPlan } from './historial-plan.servicio.js';
import { comoEstadoActividad, comoEstadoPlan } from './planes.datos.js';

type Transaccion = Prisma.TransactionClient;

/** Traduce el rechazo de una regla de ejecución al error de negocio que ve la API (05 §2–3). */
function lanzarRechazoEjecucion(rechazo: RechazoEjecucion): never {
  switch (rechazo.codigo) {
    case 'PLAN_NO_APROBADO':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'El plan todavía no está aprobado: no se puede ejecutar ninguna actividad',
        { estadoActual: rechazo.estadoPlan },
      );
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        `La actividad está en estado ${rechazo.estadoActual}`,
        { estadoActual: rechazo.estadoActual },
      );
    case 'INDEPENDENCIA_NO_DECLARADA':
      throw new ErrorDeNegocio(
        'INDEPENDENCIA_NO_DECLARADA',
        'Con un posible conflicto de independencia no se puede iniciar el trabajo',
      );
    case 'CAMBIO_PENDIENTE':
      throw new ErrorDeNegocio('CAMBIO_PENDIENTE', 'La actividad tiene un cambio por aprobar');
    case 'VIOLACION_SEGREGACION':
      throw new ErrorProhibido('VIOLACION_SEGREGACION', 'Nadie aprueba su propio programa');
  }
}

const exigir = (resultado: ResultadoEjecucion): void => {
  if (!resultado.permitido) lanzarRechazoEjecucion(resultado.rechazo);
};

/** Quien aprueba los programas inicia sin esperar aprobación (F-02, paso 2). */
const apruebaProgramas = (actor: Actor): boolean =>
  PERMISOS_POR_ROL[actor.rolBase].has('actividad.aprobar_programa');

/**
 * Ejecución de las actividades de un plan aprobado (RF-20, F-02): inicio formal con programa, área
 * notificada y declaración de independencia; aprobación del programa cuando lo inicia un Auditor; cierre
 * con las horas reales; revertir el inicio y reabrir. Las transiciones viven en `dominio/ejecucion.ts` y
 * se aplican con `updateMany … where estado = …` para que dos personas no se pisen. Todo deja su renglón
 * en el historial del plan y en la bitácora. El memorando de inicio al área llega con las plantillas de
 * correo (T-601).
 */
@Injectable()
export class EjecucionServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly historial: HistorialPlanServicio,
    private readonly avisosPlan: AvisoPlanServicio,
  ) {}

  /** Las áreas a las que se puede notificar el inicio de un trabajo. */
  async cargosNotificables(): Promise<RespuestaCargoNotificable[]> {
    const cargos = await this.prisma.cargo.findMany({
      where: { eliminadoEn: null },
      select: {
        id: true,
        area: true,
        usaParaHallazgos: true,
        titulares: { where: { hasta: null }, select: { id: true }, take: 1 },
      },
      orderBy: { area: 'asc' },
    });
    return cargos.map((cargo) => ({
      id: cargo.id,
      area: cargo.area,
      recibeHallazgos: cargo.usaParaHallazgos && cargo.titulares.length > 0,
    }));
  }

  async iniciar(
    anio: number,
    id: string,
    entrada: EntradaIniciarActividad,
    actor: Actor,
  ): Promise<{ estado: string }> {
    return this.prisma.$transaction(async (tx) => {
      const { plan, estadoPlan, actividad } = await this.cargar(tx, anio, id);
      exigir(
        puedeIniciarse({
          estadoPlan,
          estadoActividad: comoEstadoActividad(actividad.estado),
          independencia: entrada.independencia,
          cambioPendiente: actividad.solicitudPendienteId !== null,
        }),
      );
      const cargo = await tx.cargo.findFirst({
        where: { id: entrada.cargoNotificadoId, eliminadoEn: null },
        select: { id: true, area: true },
      });
      if (!cargo) throw new ErrorDeValidacion({ cargoNotificadoId: 'NO_EXISTE' });

      const aprueba = apruebaProgramas(actor);
      const nuevo = estadoTrasIniciar({ apruebaProgramas: aprueba });
      const ahora = new Date();
      const datosInicio = {
        referenciaPrograma: entrada.referenciaPrograma,
        cargoNotificadoId: cargo.id,
        independenciaDeclaradaPor: actor.usuarioId,
        declaradaEn: ahora,
        aprobadoPor: aprueba ? actor.usuarioId : null,
        aprobadoEn: aprueba ? ahora : null,
        notaDevolucion: null,
      };
      await tx.inicioActividad.upsert({
        where: { actividadId: actividad.id },
        create: { actividadId: actividad.id, ...datosInicio },
        update: datosInicio,
      });
      await this.cambiarEstado(tx, actividad.id, actividad.estado, nuevo, actor);

      await this.registrar(tx, actor, plan.id, [
        this.renglonEstado(actividad.codigo, actividad.estado, nuevo, 'actividad.iniciada'),
        {
          accion: 'actividad.iniciada',
          objeto: `Actividad ${actividad.codigo} · programa de auditoría`,
          despues: `${entrada.referenciaPrograma} · se notifica a ${cargo.area}`,
          faseBorrador: false,
        },
      ]);
      await this.auditar(tx, actor, 'actividad.iniciada', actividad.id, {
        anio,
        codigo: actividad.codigo,
        estado: nuevo,
        areaNotificada: cargo.area,
      });
      // Si el programa espera aprobación se avisa a la Jefatura; si ya inició, al área auditada (F-02).
      if (nuevo === 'inicio_por_aprobar') {
        await this.avisosPlan.programaPorAprobar(tx, anio, actividad, actor);
      } else {
        await this.avisosPlan.areaNotificada(tx, anio, actividad, cargo.id);
      }
      return { estado: nuevo };
    });
  }

  async aprobarPrograma(anio: number, id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { plan, estadoPlan, actividad } = await this.cargar(tx, anio, id);
      const inicio = actividad.inicio;
      exigir(
        puedeAprobarsePrograma(
          estadoPlan,
          comoEstadoActividad(actividad.estado),
          inicio?.independenciaDeclaradaPor ?? '',
          actor.usuarioId,
        ),
      );
      if (!inicio) throw new ErrorNoEncontrado('La actividad no tiene un inicio registrado');
      await this.cambiarEstado(tx, actividad.id, actividad.estado, 'en_ejecucion', actor);
      await tx.inicioActividad.update({
        where: { id: inicio.id },
        data: { aprobadoPor: actor.usuarioId, aprobadoEn: new Date(), notaDevolucion: null },
      });
      await this.registrar(tx, actor, plan.id, [
        this.renglonEstado(
          actividad.codigo,
          actividad.estado,
          'en_ejecucion',
          'actividad.programa_aprobado',
        ),
      ]);
      await this.auditar(tx, actor, 'actividad.programa_aprobado', actividad.id, {
        anio,
        codigo: actividad.codigo,
      });
      await this.avisosPlan.programaAprobado(
        tx,
        anio,
        actividad,
        inicio.independenciaDeclaradaPor,
        inicio.cargoNotificadoId,
        actor,
      );
    });
  }

  async devolverPrograma(anio: number, id: string, nota: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { plan, estadoPlan, actividad } = await this.cargar(tx, anio, id);
      exigir(puedeDevolverseProgramaPor(estadoPlan, comoEstadoActividad(actividad.estado)));
      if (!actividad.inicio)
        throw new ErrorNoEncontrado('La actividad no tiene un inicio registrado');
      await this.cambiarEstado(tx, actividad.id, actividad.estado, 'planificada', actor);
      await tx.inicioActividad.update({
        where: { id: actividad.inicio.id },
        data: { notaDevolucion: nota, aprobadoPor: null, aprobadoEn: null },
      });
      await this.registrar(tx, actor, plan.id, [
        {
          ...this.renglonEstado(
            actividad.codigo,
            actividad.estado,
            'planificada',
            'actividad.programa_devuelto',
          ),
          motivo: nota,
        },
      ]);
      await this.auditar(tx, actor, 'actividad.programa_devuelto', actividad.id, {
        anio,
        codigo: actividad.codigo,
        nota,
      });
      await this.avisosPlan.programaDevuelto(
        tx,
        anio,
        actividad,
        actividad.inicio.independenciaDeclaradaPor,
        nota,
        actor,
      );
    });
  }

  async cerrar(
    anio: number,
    id: string,
    entrada: EntradaCerrarActividad,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { plan, estadoPlan, actividad } = await this.cargar(tx, anio, id);
      exigir(puedeCerrarse(estadoPlan, comoEstadoActividad(actividad.estado)));
      if (entrada.informeId) {
        const informe = await tx.informeAuditoria.findUnique({
          where: { id: entrada.informeId },
          select: { id: true },
        });
        if (!informe) throw new ErrorDeValidacion({ informeId: 'NO_EXISTE' });
      }
      await this.cambiarEstado(tx, actividad.id, actividad.estado, 'ejecutada', actor, {
        horasReales: entrada.horasReales,
        diasTrabajoCampo: entrada.diasTrabajoCampo ?? null,
        informeId: entrada.informeId ?? null,
      });
      await this.registrar(tx, actor, plan.id, [
        this.renglonEstado(actividad.codigo, actividad.estado, 'ejecutada', 'actividad.cerrada'),
        {
          accion: 'actividad.cerrada',
          objeto: `Actividad ${actividad.codigo} · horas reales`,
          despues: `${String(entrada.horasReales)} h`,
          faseBorrador: false,
        },
      ]);
      await this.auditar(tx, actor, 'actividad.cerrada', actividad.id, {
        anio,
        codigo: actividad.codigo,
        horasReales: entrada.horasReales,
      });
      await this.avisosPlan.trabajoCerrado(tx, anio, actividad, entrada.horasReales, actor);
    });
  }

  async revertirInicio(
    anio: number,
    id: string,
    motivo: string | undefined,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { plan, estadoPlan, actividad } = await this.cargar(tx, anio, id);
      exigir(puedeRevertirseInicio(estadoPlan, comoEstadoActividad(actividad.estado)));
      await this.cambiarEstado(tx, actividad.id, actividad.estado, 'planificada', actor);
      if (actividad.inicio) await tx.inicioActividad.delete({ where: { id: actividad.inicio.id } });
      await this.registrar(tx, actor, plan.id, [
        {
          ...this.renglonEstado(
            actividad.codigo,
            actividad.estado,
            'planificada',
            'actividad.inicio_revertido',
          ),
          motivo: motivo?.trim() ? motivo.trim() : null,
        },
      ]);
      await this.auditar(tx, actor, 'actividad.inicio_revertido', actividad.id, {
        anio,
        codigo: actividad.codigo,
      });
    });
  }

  async reabrir(anio: number, id: string, motivo: string | undefined, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { plan, estadoPlan, actividad } = await this.cargar(tx, anio, id);
      exigir(puedeReabrirse(estadoPlan, comoEstadoActividad(actividad.estado)));
      await this.cambiarEstado(tx, actividad.id, actividad.estado, 'en_ejecucion', actor, {
        horasReales: null,
        diasTrabajoCampo: null,
        informeId: null,
      });
      await this.registrar(tx, actor, plan.id, [
        {
          ...this.renglonEstado(
            actividad.codigo,
            actividad.estado,
            'en_ejecucion',
            'actividad.reabierta',
          ),
          motivo: motivo?.trim() ? motivo.trim() : null,
        },
        {
          accion: 'actividad.reabierta',
          objeto: `Actividad ${actividad.codigo} · horas reales`,
          antes: actividad.horasReales === null ? '—' : `${String(actividad.horasReales)} h`,
          despues: '—',
          faseBorrador: false,
        },
      ]);
      await this.auditar(tx, actor, 'actividad.reabierta', actividad.id, {
        anio,
        codigo: actividad.codigo,
      });
    });
  }

  // ───────────── Apoyo ─────────────

  private async cargar(tx: Transaccion, anio: number, id: string) {
    const plan = await tx.planAuditoria.findFirst({ where: { anio, eliminadoEn: null } });
    if (!plan) throw new ErrorNoEncontrado('El plan no existe');
    const actividad = await tx.actividadPlan.findFirst({
      where: { id, planId: plan.id, eliminadoEn: null },
      include: { inicio: true },
    });
    if (!actividad) throw new ErrorNoEncontrado('La actividad no existe');
    return { plan, estadoPlan: comoEstadoPlan(plan.estado), actividad };
  }

  /** Cambia el estado solo si sigue siendo el que se leyó (dos personas no se pisan). */
  private async cambiarEstado(
    tx: Transaccion,
    id: string,
    desde: string,
    hasta: string,
    actor: Actor,
    extra: Prisma.ActividadPlanUncheckedUpdateManyInput = {},
  ): Promise<void> {
    const resultado = await tx.actividadPlan.updateMany({
      where: { id, estado: desde },
      data: { ...extra, estado: hasta, version: { increment: 1 }, actualizadoPor: actor.usuarioId },
    });
    if (resultado.count === 0) {
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'La actividad cambió de estado mientras tanto; recargue para ver lo vigente',
      );
    }
  }

  private renglonEstado(
    codigo: string,
    antes: string,
    despues: string,
    accion: string,
  ): EntradaHistorialPlan {
    return {
      accion,
      objeto: `Actividad ${codigo} · estado`,
      antes,
      despues,
      faseBorrador: false,
    };
  }

  private async registrar(
    tx: Transaccion,
    actor: Actor,
    planId: string,
    renglones: readonly EntradaHistorialPlan[],
  ): Promise<void> {
    await this.historial.registrar(tx, actor, planId, renglones);
  }

  private async auditar(
    tx: Transaccion,
    actor: Actor,
    accion: string,
    entidadId: string,
    despues: Record<string, unknown>,
  ): Promise<void> {
    await this.bitacora.registrar(
      { accion, entidad: 'actividades_plan', entidadId, despues, actor },
      tx,
    );
  }
}
