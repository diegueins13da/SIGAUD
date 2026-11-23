import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  EntradaSolicitarReprogramacion,
  EstadoHallazgo,
  NivelReprogramacion,
  RespuestaSolicitudReprogramacion,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { esDueno } from '../../dominio/propiedad.js';
import {
  nivelDeReprogramacion,
  puedeDecidirseReprogramacion,
  puedeSolicitarseReprogramacion,
  validarFechaNueva,
  type ResultadoReprogramacion,
} from '../../dominio/reprogramacion.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { AvisoEventoHallazgoServicio } from './aviso-evento.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoAprobacionServicio } from './aviso-aprobacion.servicio.js';

type Transaccion = Prisma.TransactionClient;

const dia = (fecha: Date | null): string | null => (fecha ? formatearFechaNegocio(fecha) : null);

const exigir = (resultado: ResultadoReprogramacion): void => {
  if (resultado.permitido) return;
  switch (resultado.rechazo.codigo) {
    case 'REPROGRAMACION_PENDIENTE':
      throw new ErrorDeNegocio(
        'REPROGRAMACION_PENDIENTE',
        'Ya hay una solicitud de reprogramación sin resolver para este hallazgo',
      );
    case 'FECHA_NO_FUTURA':
      throw new ErrorDeNegocio('FECHA_NO_FUTURA', 'La fecha nueva debe ser posterior a hoy');
    case 'FECHA_NO_POSTERIOR':
      throw new ErrorDeValidacion({ fechaNueva: 'FECHA_NO_POSTERIOR' });
    case 'NO_CORRESPONDE':
      throw new ErrorProhibido(
        'PROHIBIDO',
        'Esta solicitud la aprueba el auditor dueño, la Jefatura o la Gerencia, según el número de reprogramaciones',
      );
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        `El hallazgo está en estado ${resultado.rechazo.estadoActual}`,
        { estadoActual: resultado.rechazo.estadoActual },
      );
  }
};

/**
 * Reprogramación escalonada (RF-48, F-07): el área pide una fecha compromiso nueva con su justificación y la
 * aprueba o rechaza quien corresponde al número de reprogramaciones aprobadas hasta ese momento: el auditor
 * dueño, la Jefatura y, desde la 3.ª, la Gerencia General. La fecha original se conserva siempre. Si la
 * Jefatura es la dueña aprueba la 1.ª y la 2.ª (Q-08). El aviso al órgano aprobador desde la 3.ª va en el
 * trimestral (T-701).
 */
@Injectable()
export class ReprogramacionServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisosAprobacion: AvisoAprobacionServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly avisosEvento: AvisoEventoHallazgoServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private hoy(): string {
    return formatearFechaNegocio(
      fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
    );
  }

  // ───── El área solicita ─────

  async solicitar(
    id: string,
    entrada: EntradaSolicitarReprogramacion,
    actor: Actor,
  ): Promise<RespuestaSolicitudReprogramacion> {
    const cargos = await this.alcance.cargosDelActor(actor);
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Un hallazgo de otra área, o de un informe sin emitir, responde como si no existiera.
        const hallazgo = await tx.hallazgo.findFirst({
          where: {
            id,
            eliminadoEn: null,
            cargoId: { in: cargos },
            informe: { estado: 'emitido', eliminadoEn: null },
          },
        });
        if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
        const pendiente = await tx.reprogramacion.findFirst({
          where: { hallazgoId: id, estado: 'pendiente' },
          select: { id: true },
        });
        exigir(
          puedeSolicitarseReprogramacion({
            estadoHallazgo: hallazgo.estado as EstadoHallazgo,
            hayPendiente: pendiente !== null,
          }),
        );
        exigir(
          validarFechaNueva({
            fechaNueva: entrada.fechaNueva,
            fechaCompromiso: dia(hallazgo.fechaCompromiso),
            hoy: this.hoy(),
          }),
        );
        const nivel = nivelDeReprogramacion(hallazgo.cantidadReprogramaciones);
        const fechaOrigen = hallazgo.fechaCompromiso ?? hallazgo.fechaCompromisoOriginal;
        if (!fechaOrigen) throw new ErrorNoEncontrado('El hallazgo no tiene una fecha compromiso');
        await tx.reprogramacion.create({
          data: {
            hallazgoId: id,
            fechaOrigen,
            fechaNueva: new Date(`${entrada.fechaNueva}T00:00:00.000Z`),
            motivo: entrada.motivo,
            nivel,
            solicitadoPor: actor.usuarioId,
            solicitadoEn: this.reloj.ahora(),
          },
        });
        await this.evento(tx, id, actor, 'reprogramacion_solicitada', {
          fechaNueva: entrada.fechaNueva,
          nivel,
        });
        await this.auditar(tx, actor, 'hallazgo.reprogramacion_solicitada', id, undefined, {
          fechaNueva: entrada.fechaNueva,
          nivel,
          motivo: entrada.motivo,
        });
        await this.avisosAprobacion.solicitar(
          tx,
          id,
          nivel === 'auditor' ? 'dueno' : nivel === 'jefatura' ? 'jefatura_auditoria' : 'gerencia',
          `el área solicitó reprogramar la fecha compromiso al ${entrada.fechaNueva}.`,
        );
        return { nivel };
      });
    } catch (error) {
      // Dos solicitudes simultáneas chocan con el índice de «una sola pendiente por hallazgo».
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorDeNegocio(
          'REPROGRAMACION_PENDIENTE',
          'Ya hay una solicitud de reprogramación sin resolver para este hallazgo',
        );
      }
      throw error;
    }
  }

  // ───── Quien corresponde al nivel decide ─────

  async aprobar(reprogramacionId: string, nota: string | undefined, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { reprogramacion, hallazgo } = await this.cargarParaDecidir(
        tx,
        reprogramacionId,
        actor,
      );
      const fechaNueva = dia(reprogramacion.fechaNueva);
      await this.cerrarSolicitud(tx, reprogramacion.id, 'aprobada', nota, actor);
      // La fecha compromiso se mueve; la original queda como estaba (o se fija ahora si faltaba).
      const { count } = await tx.hallazgo.updateMany({
        where: { id: hallazgo.id, estado: hallazgo.estado, eliminadoEn: null },
        data: {
          fechaCompromiso: reprogramacion.fechaNueva,
          fechaCompromisoOriginal: hallazgo.fechaCompromisoOriginal ?? reprogramacion.fechaOrigen,
          cantidadReprogramaciones: { increment: 1 },
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (count === 0) {
        throw new ErrorDeConflicto(
          'TRANSICION_INVALIDA',
          'Otra persona cambió el hallazgo; recargue para ver los cambios',
        );
      }
      await this.evento(tx, hallazgo.id, actor, 'reprogramacion_aprobada', {
        nivel: reprogramacion.nivel,
        fechaOrigen: dia(reprogramacion.fechaOrigen),
        fechaNueva,
      });
      await this.auditar(
        tx,
        actor,
        'hallazgo.reprogramacion_aprobada',
        hallazgo.id,
        { fechaCompromiso: dia(hallazgo.fechaCompromiso) },
        { fechaCompromiso: fechaNueva, nivel: reprogramacion.nivel },
      );
    });
  }

  async rechazar(reprogramacionId: string, nota: string | undefined, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { reprogramacion, hallazgo } = await this.cargarParaDecidir(
        tx,
        reprogramacionId,
        actor,
      );
      if ((nota ?? '').trim() === '') {
        throw new ErrorDeNegocio('MOTIVO_REQUERIDO', 'Indique el motivo del rechazo');
      }
      await this.cerrarSolicitud(tx, reprogramacion.id, 'rechazada', nota, actor);
      await this.evento(tx, hallazgo.id, actor, 'reprogramacion_rechazada', {
        nivel: reprogramacion.nivel,
      });
      await this.auditar(tx, actor, 'hallazgo.reprogramacion_rechazada', hallazgo.id, undefined, {
        nivel: reprogramacion.nivel,
        nota: nota?.trim(),
      });
    });
  }

  // ───── Apoyo ─────

  /** La solicitud pendiente y su hallazgo, tras comprobar que `actor` corresponde a su nivel. */
  private async cargarParaDecidir(tx: Transaccion, id: string, actor: Actor) {
    const reprogramacion = await tx.reprogramacion.findUnique({ where: { id } });
    if (!reprogramacion) throw new ErrorNoEncontrado('La solicitud no existe');
    const hallazgo = await tx.hallazgo.findFirst({
      where: {
        id: reprogramacion.hallazgoId,
        eliminadoEn: null,
        informe: { estado: 'emitido', eliminadoEn: null },
      },
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    exigir(
      puedeDecidirseReprogramacion({
        nivel: reprogramacion.nivel as NivelReprogramacion,
        actorEsDueno: esDueno(actor, { duenoId: hallazgo.levantadoPor }),
        rolActor: actor.rolBase,
      }),
    );
    if (reprogramacion.estado !== 'pendiente' || hallazgo.estado !== 'en_curso') {
      throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'La solicitud ya fue resuelta', {
        estadoActual: hallazgo.estado,
      });
    }
    return { reprogramacion, hallazgo };
  }

  /** Marca la solicitud como resuelta solo si sigue pendiente, para que dos decisiones no se pisen. */
  private async cerrarSolicitud(
    tx: Transaccion,
    id: string,
    estado: 'aprobada' | 'rechazada',
    nota: string | undefined,
    actor: Actor,
  ): Promise<void> {
    const { count } = await tx.reprogramacion.updateMany({
      where: { id, estado: 'pendiente' },
      data: {
        estado,
        decididoPor: actor.usuarioId,
        decididoEn: this.reloj.ahora(),
        notaDecision: nota?.trim() === '' ? null : (nota?.trim() ?? null),
      },
    });
    if (count === 0) {
      throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'La solicitud ya fue resuelta');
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
