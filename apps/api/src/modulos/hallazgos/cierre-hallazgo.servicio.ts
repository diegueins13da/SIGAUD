import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EstadoHallazgo, RiesgoHallazgo } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeConflicto, ErrorNoEncontrado, ErrorProhibido } from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  puedeReabrirse,
  puedeRevisarEvidencias,
  requiereVerificacionPosterior,
  resultadoDeValidar,
  type NivelDeCierre,
  type ResultadoCierre,
} from '../../dominio/cierre-hallazgo.js';
import { esDueno } from '../../dominio/propiedad.js';
import { fechaLimiteDelPlazo } from '../../dominio/respuesta-hallazgo.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { AvisoEventoHallazgoServicio } from './aviso-evento.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoAprobacionServicio } from './aviso-aprobacion.servicio.js';

type Transaccion = Prisma.TransactionClient;

const exigir = (resultado: ResultadoCierre): void => {
  if (resultado.permitido) return;
  if (resultado.rechazo.codigo === 'NO_CORRESPONDE') {
    throw new ErrorProhibido(
      'PROHIBIDO',
      'Esta decisión le corresponde al auditor dueño del hallazgo o, en el 2.º nivel, a la Jefatura',
    );
  }
  throw new ErrorDeConflicto(
    'TRANSICION_INVALIDA',
    `El hallazgo está en estado ${resultado.rechazo.estadoActual}`,
    { estadoActual: resultado.rechazo.estadoActual },
  );
};

/**
 * Revisión de las evidencias y cierre en dos niveles (RF-47, F-06, SoD-4, SoD-5). El auditor dueño valida o
 * devuelve; un hallazgo de riesgo alto pasa además a la Jefatura, que aprueba el cierre o lo devuelve. Si
 * el dueño es la Jefatura, ella valida y cierra. Al cerrar un hallazgo de riesgo alto se programa su
 * verificación posterior (RF-49). El dueño también puede reabrir un hallazgo cerrado por error. Las
 * transiciones viven en `dominio/cierre-hallazgo.ts` y se aplican con `updateMany … where estado = …`.
 */
@Injectable()
export class CierreHallazgoServicio {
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

  // ───── 1.er nivel: el auditor dueño ─────

  async validar(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, entregable } = await this.cargarParaRevisar(tx, id, 'auditor', actor);
      const siguiente = resultadoDeValidar({
        nivel: 'auditor',
        riesgo: hallazgo.riesgo as RiesgoHallazgo,
        duenoEsJefatura: await this.alcance.esJefatura(hallazgo.levantadoPor, tx),
      });
      const ahora = this.reloj.ahora();
      if (siguiente === 'pendiente_jefatura') {
        await tx.entregableHallazgo.update({
          where: { id: entregable.id },
          data: { estado: 'pendiente_jefatura', validadoPor: actor.usuarioId, validadoEn: ahora },
        });
        await this.cambiarEstado(tx, id, hallazgo.estado, 'evidencia_por_aprobar_jefatura', actor);
        await this.evento(tx, id, actor, 'evidencias_validadas', {});
        await this.auditar(tx, actor, 'hallazgo.evidencias_validadas', id, undefined, {
          estado: 'evidencia_por_aprobar_jefatura',
        });
        await this.avisosAprobacion.solicitar(
          tx,
          id,
          'jefatura_auditoria',
          'las evidencias validadas por el auditor esperan la aprobación de la Jefatura para el cierre.',
        );
        return;
      }
      await tx.entregableHallazgo.update({
        where: { id: entregable.id },
        data: { estado: 'aprobado', validadoPor: actor.usuarioId, validadoEn: ahora },
      });
      await this.cerrar(tx, hallazgo, 'auditor', actor);
    });
  }

  async devolverEvidencias(id: string, nota: string, actor: Actor): Promise<void> {
    await this.devolver(id, 'auditor', nota, actor);
  }

  // ───── 2.º nivel: la Jefatura ─────

  async aprobarCierre(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, entregable } = await this.cargarParaRevisar(tx, id, 'jefatura', actor);
      await tx.entregableHallazgo.update({
        where: { id: entregable.id },
        data: { estado: 'aprobado', aprobadoPor: actor.usuarioId, aprobadoEn: this.reloj.ahora() },
      });
      await this.cerrar(tx, hallazgo, 'jefatura', actor);
    });
  }

  async devolverCierre(id: string, nota: string, actor: Actor): Promise<void> {
    await this.devolver(id, 'jefatura', nota, actor);
  }

  // ───── Reabrir ─────

  async reabrir(id: string, motivo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const hallazgo = await this.cargar(tx, id);
      const verificacion = await tx.verificacionPosterior.findUnique({ where: { hallazgoId: id } });
      exigir(
        puedeReabrirse({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          actorEsDueno: esDueno(actor, { duenoId: hallazgo.levantadoPor }),
          verificacionRegistrada: verificacion?.resultado != null,
        }),
      );
      // El entregable vuelve al área como «devuelto», con el motivo, para que complete lo que falte.
      await tx.entregableHallazgo.updateMany({
        where: { hallazgoId: id },
        data: {
          estado: 'devuelto',
          notaDevolucion: `Hallazgo reabierto: ${motivo}`,
          validadoPor: null,
          validadoEn: null,
          aprobadoPor: null,
          aprobadoEn: null,
        },
      });
      // La verificación programada se vuelve a programar al cerrar de nuevo.
      await tx.verificacionPosterior.deleteMany({ where: { hallazgoId: id } });
      await tx.hallazgo.update({ where: { id }, data: { cerradoEl: null } });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'en_curso', actor);
      await this.evento(tx, id, actor, 'reabierto', { motivo });
      await this.auditar(
        tx,
        actor,
        'hallazgo.reabierto',
        id,
        { estado: 'completado' },
        {
          estado: 'en_curso',
          motivo,
        },
      );
    });
  }

  // ───── Apoyo ─────

  private async devolver(
    id: string,
    nivel: NivelDeCierre,
    nota: string,
    actor: Actor,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, entregable } = await this.cargarParaRevisar(tx, id, nivel, actor);
      await tx.entregableHallazgo.update({
        where: { id: entregable.id },
        data: {
          estado: 'devuelto',
          notaDevolucion: nota,
          validadoPor: null,
          validadoEn: null,
        },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'en_curso', actor);
      await this.evento(tx, id, actor, 'evidencias_devueltas', { nivel });
      await this.auditar(tx, actor, 'hallazgo.evidencias_devueltas', id, undefined, {
        estado: 'en_curso',
        nivel,
        nota,
      });
    });
  }

  /** Cierra el hallazgo como completado y, si es de riesgo alto, programa su verificación posterior. */
  private async cerrar(
    tx: Transaccion,
    hallazgo: { id: string; estado: string; riesgo: string },
    nivel: NivelDeCierre,
    actor: Actor,
  ): Promise<void> {
    const hoy = this.hoy();
    await tx.hallazgo.update({
      where: { id: hallazgo.id },
      data: { cerradoEl: new Date(`${hoy}T00:00:00.000Z`), porcentajeAvance: 100 },
    });
    let venceEl: string | null = null;
    if (requiereVerificacionPosterior(hallazgo.riesgo as RiesgoHallazgo)) {
      const { diasVerificacionPosterior } = await tx.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { diasVerificacionPosterior: true },
      });
      venceEl = fechaLimiteDelPlazo(hoy, diasVerificacionPosterior);
      await tx.verificacionPosterior.upsert({
        where: { hallazgoId: hallazgo.id },
        create: { hallazgoId: hallazgo.id, venceEl: new Date(`${venceEl}T00:00:00.000Z`) },
        update: { venceEl: new Date(`${venceEl}T00:00:00.000Z`) },
      });
    }
    await this.cambiarEstado(tx, hallazgo.id, hallazgo.estado, 'completado', actor);
    await this.evento(tx, hallazgo.id, actor, 'hallazgo_cerrado', {
      nivel,
      verificacionEl: venceEl,
    });
    await this.auditar(tx, actor, 'hallazgo.cerrado', hallazgo.id, undefined, {
      estado: 'completado',
      nivel,
      verificacionEl: venceEl,
    });
  }

  private async cargar(tx: Transaccion, id: string) {
    const hallazgo = await tx.hallazgo.findFirst({
      where: { id, eliminadoEn: null, informe: { estado: 'emitido', eliminadoEn: null } },
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    return hallazgo;
  }

  /** Hallazgo y entregable listos para que `actor` los revise en el `nivel` indicado. */
  private async cargarParaRevisar(tx: Transaccion, id: string, nivel: NivelDeCierre, actor: Actor) {
    const hallazgo = await this.cargar(tx, id);
    exigir(
      puedeRevisarEvidencias({
        nivel,
        estadoHallazgo: hallazgo.estado as EstadoHallazgo,
        actorEsDueno: esDueno(actor, { duenoId: hallazgo.levantadoPor }),
        actorEsJefatura: actor.rolBase === 'jefatura_auditoria',
      }),
    );
    const entregable = await tx.entregableHallazgo.findUnique({ where: { hallazgoId: id } });
    if (!entregable) throw new ErrorNoEncontrado('El hallazgo no tiene un entregable esperado');
    return { hallazgo, entregable };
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
