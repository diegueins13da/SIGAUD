import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  EntradaResponderHallazgo,
  EstadoHallazgo,
  RespuestaAlResponder,
  RiesgoHallazgo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { esDueno } from '../../dominio/propiedad.js';
import {
  excedePlazoMaximo,
  fechaLimiteDelPlazo,
  plazoMaximoEnDias,
  puedeDecidirDiscrepancia,
  puedeResponderse,
  puedeRevisarPlan,
  resultadoDeAprobarPlan,
  validarFechaPropuesta,
  type ResultadoRespuesta,
  type ResultadoRevision,
} from '../../dominio/respuesta-hallazgo.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { AvisoEventoHallazgoServicio } from './aviso-evento.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoAprobacionServicio } from './aviso-aprobacion.servicio.js';

type Transaccion = Prisma.TransactionClient;

/** Estados del plan de acción que siguen "vivos" y se reemplazan cuando el área responde de nuevo. */
const PLANES_VIVOS = [
  'pendiente_auditor',
  'pendiente_jefatura',
  'devuelto',
  'discrepancia_abierta',
];

const exigirRespuesta = (resultado: ResultadoRespuesta): void => {
  if (resultado.permitido) return;
  if (resultado.rechazo.codigo === 'FECHA_NO_FUTURA') {
    throw new ErrorDeNegocio('FECHA_NO_FUTURA', 'La fecha propuesta debe ser posterior a hoy');
  }
  throw new ErrorDeConflicto(
    'TRANSICION_INVALIDA',
    `El hallazgo está en estado ${resultado.rechazo.estadoActual}`,
    { estadoActual: resultado.rechazo.estadoActual },
  );
};

const exigirRevision = (resultado: ResultadoRevision) => {
  if (resultado.permitido) return resultado.nivel;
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
 * Respuesta de la administración, revisión del plan de acción y decisión ante una discrepancia (F-05,
 * RF-41 a RF-43). El área elige entre aceptar con un plan, discrepar o proponer asumir el riesgo (este
 * último lo resuelve T-508). El auditor dueño aprueba o devuelve el plan; si la fecha excede el plazo
 * máximo —contado desde el día de la respuesta— aprueba además la Jefatura (SoD-3). Las transiciones viven
 * en `dominio/respuesta-hallazgo.ts` y se aplican con `updateMany … where estado = …`. Los correos de
 * aviso llegan con T-601.
 */
@Injectable()
export class RespuestaHallazgoServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly avisosAprobacion: AvisoAprobacionServicio,
    private readonly avisosEvento: AvisoEventoHallazgoServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private hoy(): string {
    return formatearFechaNegocio(
      fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
    );
  }

  // ───── El área responde ─────

  async responder(
    id: string,
    entrada: EntradaResponderHallazgo,
    actor: Actor,
  ): Promise<RespuestaAlResponder> {
    const cargos = await this.alcance.cargosDelActor(actor);
    return this.prisma.$transaction(async (tx) => {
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
      const estado = hallazgo.estado as EstadoHallazgo;
      exigirRespuesta(puedeResponderse(estado));
      const hoy = this.hoy();

      let resultado: RespuestaAlResponder = { requiereJefatura: false, fechaLimite: null };
      let nuevoEstado: EstadoHallazgo;
      let evento: string;
      let datosEvento: Prisma.InputJsonObject = { postura: entrada.postura };

      // Una respuesta nueva reemplaza al plan que quedó devuelto o abierto.
      await tx.planAccion.updateMany({
        where: { hallazgoId: id, estado: { in: PLANES_VIVOS } },
        data: { estado: 'reemplazado' },
      });

      if (entrada.postura === 'acepta') {
        exigirRespuesta(validarFechaPropuesta(entrada.fechaPropuesta, hoy));
        const plazos = await this.plazos();
        const dias = plazoMaximoEnDias(hallazgo.riesgo as RiesgoHallazgo, plazos);
        const excede = excedePlazoMaximo(entrada.fechaPropuesta, hoy, dias);
        await tx.planAccion.create({
          data: {
            hallazgoId: id,
            postura: 'acepta',
            accion: entrada.accion,
            ejecutor: entrada.ejecutor,
            fechaPropuesta: new Date(`${entrada.fechaPropuesta}T00:00:00.000Z`),
            excedePlazo: excede,
            estado: 'pendiente_auditor',
            enviadoPor: actor.usuarioId,
            enviadoEn: this.reloj.ahora(),
          },
        });
        resultado = { requiereJefatura: excede, fechaLimite: fechaLimiteDelPlazo(hoy, dias) };
        nuevoEstado = 'plan_por_aprobar_auditor';
        evento = 'plan_enviado';
        datosEvento = {
          postura: entrada.postura,
          fechaPropuesta: entrada.fechaPropuesta,
          excedePlazo: excede,
        };
      } else if (entrada.postura === 'discrepa') {
        await tx.planAccion.create({
          data: {
            hallazgoId: id,
            postura: 'discrepa',
            argumento: entrada.argumento,
            estado: 'discrepancia_abierta',
            enviadoPor: actor.usuarioId,
            enviadoEn: this.reloj.ahora(),
          },
        });
        nuevoEstado = 'discrepancia';
        evento = 'discrepancia_enviada';
      } else {
        await tx.riesgoAsumido.create({
          data: {
            hallazgoId: id,
            justificacion: entrada.justificacion,
            solicitadoPor: actor.usuarioId,
            solicitadoEn: this.reloj.ahora(),
          },
        });
        nuevoEstado = 'riesgo_por_aprobar_gerencia';
        evento = 'riesgo_asumido_propuesto';
      }

      await this.cambiarEstado(tx, id, estado, nuevoEstado, actor);
      await this.evento(tx, id, actor, evento, datosEvento);
      await this.auditar(
        tx,
        actor,
        'hallazgo.respondido',
        id,
        { estado },
        {
          estado: nuevoEstado,
          postura: entrada.postura,
        },
      );
      await this.avisosAprobacion.solicitar(
        tx,
        id,
        entrada.postura === 'asume_riesgo' ? 'gerencia' : 'dueno',
        entrada.postura === 'acepta'
          ? 'el área presentó su plan de acción y espera su revisión.'
          : entrada.postura === 'discrepa'
            ? 'el área discrepa del hallazgo y espera su decisión.'
            : 'el área propone asumir el riesgo y espera la decisión de la Gerencia.',
      );
      return resultado;
    });
  }

  // ───── El auditor revisa el plan ─────

  async aprobarPlan(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, plan, nivel, duenoEsJefatura } = await this.cargarParaRevisar(
        tx,
        id,
        actor,
      );
      const siguiente = resultadoDeAprobarPlan({
        nivel,
        excedePlazo: plan.excedePlazo,
        duenoEsJefatura,
      });
      const ahora = this.reloj.ahora();
      const revision: Prisma.PlanAccionUpdateManyMutationInput =
        nivel === 'auditor'
          ? { revisadoPor: actor.usuarioId, revisadoEn: ahora }
          : { revisadoJefaturaPor: actor.usuarioId, revisadoJefaturaEn: ahora };

      if (siguiente === 'pendiente_jefatura') {
        await tx.planAccion.update({
          where: { id: plan.id },
          data: { ...revision, estado: 'pendiente_jefatura', notaRevision: null },
        });
        await this.cambiarEstado(tx, id, hallazgo.estado, 'plan_por_aprobar_jefatura', actor);
        await this.evento(tx, id, actor, 'plan_aprobado_auditor', {});
        await this.auditar(tx, actor, 'hallazgo.plan_aprobado_auditor', id, undefined, {
          estado: 'plan_por_aprobar_jefatura',
        });
        await this.avisosAprobacion.solicitar(
          tx,
          id,
          'jefatura_auditoria',
          'el plan de acción excede el plazo máximo y espera la aprobación de la Jefatura.',
        );
        return;
      }
      await tx.planAccion.update({
        where: { id: plan.id },
        data: { ...revision, estado: 'aprobado', notaRevision: null },
      });
      // El plan aprobado fija la fecha compromiso; la original se conserva para las reprogramaciones.
      await tx.hallazgo.update({
        where: { id },
        data: {
          fechaCompromiso: plan.fechaPropuesta,
          fechaCompromisoOriginal: hallazgo.fechaCompromisoOriginal ?? plan.fechaPropuesta,
        },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'en_curso', actor);
      await this.evento(tx, id, actor, 'plan_aprobado', { nivel });
      await this.auditar(tx, actor, 'hallazgo.plan_aprobado', id, undefined, {
        estado: 'en_curso',
        nivel,
      });
    });
  }

  async devolverPlan(id: string, nota: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, plan, nivel } = await this.cargarParaRevisar(tx, id, actor);
      const ahora = this.reloj.ahora();
      await tx.planAccion.update({
        where: { id: plan.id },
        data: {
          estado: 'devuelto',
          notaRevision: nota,
          ...(nivel === 'auditor'
            ? { revisadoPor: actor.usuarioId, revisadoEn: ahora }
            : { revisadoJefaturaPor: actor.usuarioId, revisadoJefaturaEn: ahora }),
        },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'plan_devuelto', actor);
      await this.evento(tx, id, actor, 'plan_devuelto', { nivel });
      await this.auditar(tx, actor, 'hallazgo.plan_devuelto', id, undefined, {
        estado: 'plan_devuelto',
        nivel,
        nota,
      });
    });
  }

  // ───── El auditor decide ante una discrepancia ─────

  /** Mantiene el hallazgo: el área debe presentar un plan. */
  async mantenerHallazgo(id: string, nota: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, plan } = await this.cargarDiscrepancia(tx, id, actor);
      await tx.planAccion.update({
        where: { id: plan.id },
        data: {
          estado: 'devuelto',
          notaRevision: nota,
          revisadoPor: actor.usuarioId,
          revisadoEn: this.reloj.ahora(),
        },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'plan_devuelto', actor);
      await this.evento(tx, id, actor, 'discrepancia_mantenida', {});
      await this.auditar(tx, actor, 'hallazgo.discrepancia_mantenida', id, undefined, {
        estado: 'plan_devuelto',
        nota,
      });
    });
  }

  /** Acepta el descargo: el hallazgo se cierra como desestimado (se informa en el trimestral). */
  async aceptarDescargo(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { hallazgo, plan } = await this.cargarDiscrepancia(tx, id, actor);
      await tx.planAccion.update({
        where: { id: plan.id },
        data: {
          estado: 'discrepancia_aceptada',
          revisadoPor: actor.usuarioId,
          revisadoEn: this.reloj.ahora(),
        },
      });
      await tx.hallazgo.update({
        where: { id },
        data: { cerradoEl: new Date(`${this.hoy()}T00:00:00.000Z`) },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'desestimado', actor);
      await this.evento(tx, id, actor, 'descargo_aceptado', {});
      await this.auditar(tx, actor, 'hallazgo.descargo_aceptado', id, undefined, {
        estado: 'desestimado',
      });
    });
  }

  // ───── Apoyo ─────

  private async plazos() {
    const configuracion = await this.prisma.configuracionAuditoria.findUniqueOrThrow({
      where: { id: 1 },
      select: { plazoDiasAlto: true, plazoDiasMedio: true, plazoDiasBajo: true },
    });
    return {
      alto: configuracion.plazoDiasAlto,
      medio: configuracion.plazoDiasMedio,
      bajo: configuracion.plazoDiasBajo,
    };
  }

  private async cargar(tx: Transaccion, id: string) {
    const hallazgo = await tx.hallazgo.findFirst({
      where: { id, eliminadoEn: null, informe: { eliminadoEn: null } },
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    return hallazgo;
  }

  /** Hallazgo con el plan que se revisa y la relación de quien lo hace (dueño o Jefatura). */
  private async cargarParaRevisar(tx: Transaccion, id: string, actor: Actor) {
    const hallazgo = await this.cargar(tx, id);
    const nivel = exigirRevision(
      puedeRevisarPlan({
        estadoHallazgo: hallazgo.estado as EstadoHallazgo,
        actorEsDueno: esDueno(actor, { duenoId: hallazgo.levantadoPor }),
        actorEsJefatura: actor.rolBase === 'jefatura_auditoria',
      }),
    );
    const plan = await tx.planAccion.findFirst({
      where: { hallazgoId: id, estado: { in: ['pendiente_auditor', 'pendiente_jefatura'] } },
      orderBy: { enviadoEn: 'desc' },
    });
    if (!plan) throw new ErrorNoEncontrado('El hallazgo no tiene un plan por revisar');
    return {
      hallazgo,
      plan,
      nivel,
      duenoEsJefatura: await this.alcance.esJefatura(hallazgo.levantadoPor, tx),
    };
  }

  private async cargarDiscrepancia(tx: Transaccion, id: string, actor: Actor) {
    const hallazgo = await this.cargar(tx, id);
    exigirRevision(
      puedeDecidirDiscrepancia({
        estadoHallazgo: hallazgo.estado as EstadoHallazgo,
        actorEsDueno: esDueno(actor, { duenoId: hallazgo.levantadoPor }),
      }),
    );
    const plan = await tx.planAccion.findFirst({
      where: { hallazgoId: id, estado: 'discrepancia_abierta' },
      orderBy: { enviadoEn: 'desc' },
    });
    if (!plan) throw new ErrorNoEncontrado('El hallazgo no tiene una discrepancia abierta');
    return { hallazgo, plan };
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
