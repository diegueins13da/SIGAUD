import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EstadoHallazgo, EstadoRiesgoAsumido } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeConflicto, ErrorDeNegocio, ErrorNoEncontrado } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  puedeDecidirseRiesgo,
  puedeRechazarseRiesgo,
  puedeTomarseConocimiento,
  type ResultadoRiesgo,
} from '../../dominio/riesgo-asumido.js';
import { AvisoEventoHallazgoServicio } from './aviso-evento.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';

type Transaccion = Prisma.TransactionClient;

const exigir = (resultado: ResultadoRiesgo): void => {
  if (resultado.permitido) return;
  switch (resultado.rechazo.codigo) {
    case 'ACTA_REQUERIDA':
      throw new ErrorDeNegocio('ACTA_REQUERIDA', 'Indique el número de acta de conocimiento');
    case 'MOTIVO_REQUERIDO':
      throw new ErrorDeNegocio('MOTIVO_REQUERIDO', 'Indique el motivo del rechazo');
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        `El hallazgo está en estado ${resultado.rechazo.estadoHallazgo}`,
        { estadoActual: resultado.rechazo.estadoHallazgo },
      );
  }
};

/**
 * Riesgo asumido (RF-44, CA-05.3, SoD-7): la Gerencia General aprueba (el hallazgo queda `riesgo_asumido`,
 * distinto de «completado») o rechaza con un motivo (vuelve a `plan_devuelto` para que el área presente un
 * plan); después el órgano aprobador toma conocimiento con el número de acta. Ningún auditor decide: la
 * restricción la imponen los permisos `riesgo_asumido.*`. Los avisos por correo llegan con T-601 y la bandeja
 * «Por aprobar» del órgano con T-603.
 */
@Injectable()
export class RiesgoAsumidoServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisosEvento: AvisoEventoHallazgoServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  async aprobar(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, riesgo } = await this.cargar(tx, id);
      exigir(
        puedeDecidirseRiesgo({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          estadoRiesgo: riesgo.estado as EstadoRiesgoAsumido,
        }),
      );
      await tx.riesgoAsumido.update({
        where: { id: riesgo.id },
        data: { estado: 'aprobado', decididoPor: actor.usuarioId, decididoEn: this.reloj.ahora() },
      });
      // Es un cierre, pero distinto de «completado»: no cuenta como cumplido en los indicadores.
      await tx.hallazgo.update({
        where: { id },
        data: { cerradoEl: new Date(`${this.hoy()}T00:00:00.000Z`) },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'riesgo_asumido', actor);
      await this.evento(tx, id, actor, 'riesgo_asumido_aprobado', {});
      await this.auditar(tx, actor, 'hallazgo.riesgo_asumido_aprobado', id, undefined, {
        estado: 'riesgo_asumido',
      });
    });
  }

  async rechazar(id: string, motivo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, riesgo } = await this.cargar(tx, id);
      exigir(
        puedeRechazarseRiesgo({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          estadoRiesgo: riesgo.estado as EstadoRiesgoAsumido,
          motivo,
        }),
      );
      await tx.riesgoAsumido.update({
        where: { id: riesgo.id },
        data: {
          estado: 'rechazado',
          motivoRechazo: motivo.trim(),
          decididoPor: actor.usuarioId,
          decididoEn: this.reloj.ahora(),
        },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'plan_devuelto', actor);
      await this.evento(tx, id, actor, 'riesgo_asumido_rechazado', {});
      await this.auditar(tx, actor, 'hallazgo.riesgo_asumido_rechazado', id, undefined, {
        estado: 'plan_devuelto',
        motivo: motivo.trim(),
      });
    });
  }

  /** El órgano aprobador deja constancia con el número de acta; el hallazgo sigue como `riesgo_asumido`. */
  async tomarConocimiento(id: string, acta: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, riesgo } = await this.cargar(tx, id);
      exigir(
        puedeTomarseConocimiento({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          estadoRiesgo: riesgo.estado as EstadoRiesgoAsumido,
          acta,
        }),
      );
      const { count } = await tx.riesgoAsumido.updateMany({
        where: { id: riesgo.id, estado: 'aprobado' },
        data: { estado: 'conocido', actaOrgano: acta.trim(), conocidoEn: this.reloj.ahora() },
      });
      if (count === 0) {
        throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'El conocimiento ya fue registrado');
      }
      await this.evento(tx, id, actor, 'riesgo_asumido_conocido', { acta: acta.trim() });
      await this.auditar(tx, actor, 'hallazgo.riesgo_asumido_conocido', id, undefined, {
        acta: acta.trim(),
      });
    });
  }

  // ───── Apoyo ─────

  private hoy(): string {
    return formatearFechaNegocio(
      fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
    );
  }

  /** El hallazgo con su propuesta de riesgo más reciente; sin ninguna, responde como si no existiera. */
  private async cargar(tx: Transaccion, id: string) {
    const hallazgo = await tx.hallazgo.findFirst({
      where: { id, eliminadoEn: null, informe: { estado: 'emitido', eliminadoEn: null } },
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    const riesgo = await tx.riesgoAsumido.findFirst({
      where: { hallazgoId: id },
      // La vigente primero (`rechazado` queda al final por orden alfabético), aunque compartan la hora.
      orderBy: [{ estado: 'asc' }, { solicitadoEn: 'desc' }],
    });
    if (!riesgo) throw new ErrorNoEncontrado('El hallazgo no tiene un riesgo propuesto');
    return { hallazgo, riesgo };
  }

  /** Cambia el estado solo si nadie lo cambió antes; así dos decisiones simultáneas no se pisan. */
  private async cambiarEstado(
    tx: Transaccion,
    id: string,
    desde: string,
    hacia: EstadoHallazgo,
    actor: Actor,
  ): Promise<void> {
    const { count } = await tx.hallazgo.updateMany({
      where: { id, estado: desde, eliminadoEn: null },
      data: { estado: hacia, version: { increment: 1 }, actualizadoPor: actor.usuarioId },
    });
    if (count === 0) {
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'Otra persona cambió el hallazgo; recargue para ver los cambios',
      );
    }
  }

  private async evento(
    tx: Transaccion,
    hallazgoId: string,
    actor: Actor,
    tipo: string,
    datos: Prisma.InputJsonObject,
  ) {
    const evento = await tx.eventoHallazgo.create({
      data: {
        hallazgoId,
        actorId: actor.usuarioId,
        nombreActor: actor.nombreCompleto,
        tipo,
        datos,
      },
    });
    // Las decisiones que vuelven al área se le avisan en la misma transacción.
    await this.avisosEvento.alRegistrar(tx, hallazgoId, tipo, actor);
    return evento;
  }

  private auditar(
    tx: Transaccion,
    actor: Actor,
    accion: string,
    hallazgoId: string,
    antes: unknown,
    despues: unknown,
  ): Promise<void> {
    return this.bitacora.registrar(
      { accion, entidad: 'hallazgos', entidadId: hallazgoId, antes, despues, actor },
      tx,
    );
  }
}
