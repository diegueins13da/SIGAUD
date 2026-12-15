import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../../comun/actor.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';

/** Quienes siguen el plan: el equipo de Auditoría y, una vez aprobado, la Gerencia y el órgano aprobador (Q-11). */
const ROLES_QUE_SIGUEN_EL_PLAN = [
  'auditor',
  'jefatura_auditoria',
  'gerencia',
  'organo_aprobador',
] as const;

interface ActividadAvisada {
  readonly id?: string;
  readonly codigo: string;
  readonly nombre: string;
}

/**
 * Avisos del PAAR por correo y por la campana (RF-70): cuando el plan se aprueba, se anula o se envía; cuando a una
 * persona del equipo le toca un trabajo; cuando el programa de una auditoría espera aprobación, se aprueba o se
 * devuelve; cuando el área auditada debe saber que se inicia un trabajo en ella; y cuando se cierra un trabajo.
 * Salen dentro de la misma transacción que el cambio y nunca llegan a quien lo hizo.
 */
@Injectable()
export class AvisoPlanServicio {
  constructor(private readonly avisos: AvisosServicio) {}

  private enlace(anio: number) {
    return { texto: 'Abrir el plan', ruta: `/paar/${String(anio)}` };
  }

  async planAprobado(
    tx: Prisma.TransactionClient,
    plan: { id: string; anio: number; acta: string },
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `PAAR ${String(plan.anio)} aprobado`,
        parrafos: [
          `${actor.nombreCompleto} registró la aprobación del plan anual ${String(plan.anio)} (acta ${plan.acta}).`,
          'Desde ahora, cualquier actividad nueva o cambio se pide como solicitud y la aprueba la Jefatura de Auditoría Interna.',
        ],
        para: { roles: ROLES_QUE_SIGUEN_EL_PLAN, excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(plan.anio),
      },
      tx,
    );
    await this.asignaciones(tx, plan, actor);
  }

  /** A cada persona del equipo con cuenta, los trabajos y las horas que el plan le asignó. */
  private async asignaciones(
    tx: Prisma.TransactionClient,
    plan: { id: string; anio: number },
    actor: Actor,
  ): Promise<void> {
    const filas = await tx.horasActividad.findMany({
      where: {
        horas: { gt: 0 },
        actividad: { planId: plan.id, eliminadoEn: null },
        integrante: { usuarioId: { not: null }, activo: true },
      },
      select: {
        horas: true,
        integrante: { select: { usuarioId: true } },
        actividad: { select: { codigo: true, nombre: true } },
      },
      orderBy: { actividad: { codigo: 'asc' } },
    });
    const porPersona = new Map<string, string[]>();
    for (const fila of filas) {
      const usuarioId = fila.integrante.usuarioId;
      if (usuarioId === null || usuarioId === actor.usuarioId) continue;
      const lista = porPersona.get(usuarioId) ?? [];
      lista.push(`${fila.actividad.codigo} · ${fila.actividad.nombre} (${String(fila.horas)} h)`);
      porPersona.set(usuarioId, lista);
    }
    for (const [usuarioId, trabajos] of porPersona) {
      await this.avisos.avisarDirecto(
        {
          asunto: `Trabajos que le asignó el PAAR ${String(plan.anio)}`,
          parrafos: [
            `El plan anual ${String(plan.anio)} fue aprobado y le asigna ${String(trabajos.length)} trabajo(s):`,
            ...trabajos,
          ],
          para: { usuarioIds: [usuarioId] },
          enlace: this.enlace(plan.anio),
        },
        tx,
      );
    }
  }

  async planAnulado(
    tx: Prisma.TransactionClient,
    plan: { anio: number },
    motivo: string,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `Se anuló la aprobación del PAAR ${String(plan.anio)}`,
        parrafos: [
          `${actor.nombreCompleto} anuló la aprobación del plan anual ${String(plan.anio)}; vuelve a borrador.`,
          `Motivo: ${motivo.trim()}`,
          'Las solicitudes de cambio que estaban pendientes se rechazaron.',
        ],
        para: { roles: ROLES_QUE_SIGUEN_EL_PLAN, excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(plan.anio),
      },
      tx,
    );
  }

  /** Quien pidió un cambio que quedó sin efecto porque se anuló la aprobación del plan. */
  async solicitudRechazadaPorAnulacion(
    tx: Prisma.TransactionClient,
    anio: number,
    solicitanteId: string,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `Su solicitud de cambio al PAAR ${String(anio)} quedó sin efecto`,
        parrafos: [
          `${actor.nombreCompleto} anuló la aprobación del plan anual ${String(anio)}, por lo que su solicitud de cambio pendiente se rechazó.`,
          'Con el plan otra vez en borrador, el cambio se hace directamente en el plan; si el plan se vuelve a aprobar, pídalo de nuevo.',
        ],
        para: { usuarioIds: [solicitanteId], excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(anio),
      },
      tx,
    );
  }

  /** El Auditor avisa que el borrador del PAAR está listo: la Jefatura lo revisa (F-01, paso 6). */
  async planListoParaRevision(
    tx: Prisma.TransactionClient,
    plan: { anio: number },
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `PAAR ${String(plan.anio)} listo para revisión`,
        parrafos: [
          `${actor.nombreCompleto} avisa que el borrador del plan anual ${String(plan.anio)} está listo para su revisión.`,
        ],
        para: { roles: ['jefatura_auditoria'], excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(plan.anio),
      },
      tx,
    );
  }

  async planEnviado(
    tx: Prisma.TransactionClient,
    plan: { anio: number },
    enviadoEl: string,
    fueraDePlazo: boolean,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `PAAR ${String(plan.anio)} enviado al ente de control`,
        parrafos: [
          `${actor.nombreCompleto} registró el envío del plan anual ${String(plan.anio)} al ente de control el ${enviadoEl}.`,
          ...(fueraDePlazo ? ['El envío quedó fuera de la fecha límite configurada.'] : []),
        ],
        para: { roles: ROLES_QUE_SIGUEN_EL_PLAN, excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(plan.anio),
      },
      tx,
    );
  }

  /** La Jefatura debe aprobar el programa de una auditoría que inició un Auditor. */
  async programaPorAprobar(
    tx: Prisma.TransactionClient,
    anio: number,
    actividad: ActividadAvisada,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarPorRegla(
      {
        regla: 'solicitud_aprobacion',
        valores: { codigo: actividad.codigo },
        para: { roles: ['jefatura_auditoria'] },
        detalle: `${actor.nombreCompleto} inició el trabajo ${actividad.codigo} (${actividad.nombre}) del PAAR ${String(anio)} y espera que apruebe su programa de auditoría.`,
        enlace: this.enlace(anio),
      },
      tx,
    );
  }

  async programaAprobado(
    tx: Prisma.TransactionClient,
    anio: number,
    actividad: ActividadAvisada,
    solicitanteId: string,
    cargoNotificadoId: string | null,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `Programa aprobado: ${actividad.codigo}`,
        parrafos: [
          `${actor.nombreCompleto} aprobó el programa de auditoría del trabajo ${actividad.codigo} (${actividad.nombre}). Ya puede ejecutarlo.`,
        ],
        para: { usuarioIds: [solicitanteId], excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(anio),
      },
      tx,
    );
    if (cargoNotificadoId !== null) {
      await this.areaNotificada(tx, anio, actividad, cargoNotificadoId);
    }
  }

  async programaDevuelto(
    tx: Prisma.TransactionClient,
    anio: number,
    actividad: ActividadAvisada,
    solicitanteId: string,
    nota: string,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `Programa devuelto: ${actividad.codigo}`,
        parrafos: [
          `${actor.nombreCompleto} devolvió el programa de auditoría del trabajo ${actividad.codigo} (${actividad.nombre}).`,
          `Observación: ${nota.trim()}`,
        ],
        para: { usuarioIds: [solicitanteId], excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(anio),
      },
      tx,
    );
  }

  /** El área auditada se entera de que Auditoría Interna inicia un trabajo en ella (F-02). */
  async areaNotificada(
    tx: Prisma.TransactionClient,
    anio: number,
    actividad: ActividadAvisada,
    cargoNotificadoId: string,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `Auditoría Interna inicia un trabajo en su área: ${actividad.codigo}`,
        parrafos: [
          `Auditoría Interna inicia el trabajo ${actividad.codigo} (${actividad.nombre}) del plan anual ${String(anio)} en su área.`,
          'El equipo de auditoría se pondrá en contacto para coordinar la información que necesitará.',
        ],
        para: { cargoId: cargoNotificadoId },
      },
      tx,
    );
  }

  async trabajoCerrado(
    tx: Prisma.TransactionClient,
    anio: number,
    actividad: ActividadAvisada,
    horasReales: number,
    actor: Actor,
  ): Promise<void> {
    await this.avisos.avisarDirecto(
      {
        asunto: `Trabajo ejecutado: ${actividad.codigo}`,
        parrafos: [
          `${actor.nombreCompleto} cerró el trabajo ${actividad.codigo} (${actividad.nombre}) del PAAR ${String(anio)} con ${String(horasReales)} horas reales.`,
        ],
        para: { roles: ['jefatura_auditoria'], excluirUsuarioIds: [actor.usuarioId] },
        enlace: this.enlace(anio),
      },
      tx,
    );
  }
}
