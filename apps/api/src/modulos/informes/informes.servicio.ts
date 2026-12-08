import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type InformeAuditoria } from '@prisma/client';
import type {
  EntradaActualizarInforme,
  EntradaCrearInforme,
  EntradaReunionCierre,
  EstadoInforme,
  OrigenInforme,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorDeValidacion,
  ErrorNoEncontrado,
  ErrorProhibido,
  conflictoDeVersion,
} from '../../comun/errores.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  aplicarPatronCodigo,
  puedeDevolverse,
  puedeEmitirse,
  puedeEnviarseARevision,
  puedeModificarse,
  puedeRetirarse,
  puedeRevertirseEmision,
  siguienteConsecutivo,
  type RechazoInforme,
  type ResultadoInforme,
} from '../../dominio/informe.js';
import { AlmacenamientoServicio } from '../archivos/almacenamiento.servicio.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';
import { InformesRepositorio } from './informes.repositorio.js';

type Transaccion = Prisma.TransactionClient;

const INTENTOS_DE_CODIGO = 5;

/** Traduce el rechazo de una regla del informe al error de negocio que ve la API (05 §2–3). */
function lanzarRechazo(rechazo: RechazoInforme): never {
  switch (rechazo.codigo) {
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        `El informe está en estado ${rechazo.estadoActual}`,
        { estadoActual: rechazo.estadoActual },
      );
    case 'SIN_REVISION':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'El informe de la Jefatura no pasa por revisión: se emite directamente',
      );
    case 'VIOLACION_SEGREGACION':
      throw new ErrorProhibido('VIOLACION_SEGREGACION', 'Nadie revisa ni emite su propio informe');
    case 'INFORME_NO_LISTO':
      throw new ErrorDeNegocio('INFORME_NO_LISTO', 'Faltan requisitos para emitir el informe', {
        faltantes: rechazo.faltantes,
      });
    case 'INFORME_CON_ACTIVIDAD':
      throw new ErrorDeNegocio(
        'INFORME_CON_ACTIVIDAD',
        'Algún responsable ya registró plan o avance: no se puede revertir la emisión',
      );
  }
}

const exigir = (resultado: ResultadoInforme): void => {
  if (!resultado.permitido) lanzarRechazo(resultado.rechazo);
};

const esDuplicadoDeCodigo = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002' &&
  JSON.stringify(error.meta?.target ?? '').includes('codigo');

interface InformeCargado {
  readonly informe: InformeAuditoria;
  readonly esDueno: boolean;
  readonly duenoEsJefatura: boolean;
}

/**
 * Casos de uso del informe de auditoría (F-04, RF-30 a RF-36). Las transiciones viven en
 * `dominio/informe.ts`; aquí se aplican con `updateMany … where estado = …` para que dos personas no se
 * pisen, siempre con su renglón en la bitácora. Los correos de la emisión llegan con T-601.
 */
@Injectable()
export class InformesServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisos: AvisosServicio,
    private readonly repositorio: InformesRepositorio,
    private readonly almacenamiento: AlmacenamientoServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  // ───── Registro y edición ─────

  async crear(entrada: EntradaCrearInforme, actor: Actor): Promise<{ id: string; codigo: string }> {
    for (let intento = 1; ; intento++) {
      try {
        return await this.crearUnaVez(entrada, actor);
      } catch (error) {
        // Dos informes registrados a la vez pueden calcular el mismo número: se recalcula.
        if (
          entrada.codigo === undefined &&
          esDuplicadoDeCodigo(error) &&
          intento < INTENTOS_DE_CODIGO
        ) {
          continue;
        }
        throw error;
      }
    }
  }

  private async crearUnaVez(
    entrada: EntradaCrearInforme,
    actor: Actor,
  ): Promise<{ id: string; codigo: string }> {
    const anio = fechaDeNegocio(
      this.reloj.ahora(),
      this.configuracion.zonaHoraria,
    ).getUTCFullYear();
    return this.prisma.$transaction(async (tx) => {
      if (entrada.actividadId) await this.exigirActividad(tx, entrada.actividadId);
      const codigo = entrada.codigo ?? (await this.generarCodigo(tx, entrada.origen, anio));
      if (entrada.codigo !== undefined) {
        const repetido = await tx.informeAuditoria.findUnique({
          where: { codigo },
          select: { id: true },
        });
        if (repetido) throw new ErrorDeValidacion({ codigo: 'DUPLICADO' });
      }
      const carpetaNas = await this.almacenamiento.crearCarpetaDeInforme(anio, codigo);
      const informe = await tx.informeAuditoria.create({
        data: {
          codigo,
          asunto: entrada.asunto,
          origen: entrada.origen,
          ...(entrada.actividadId ? { actividadId: entrada.actividadId } : {}),
          carpetaNas,
          creadoPor: actor.usuarioId,
          actualizadoPor: actor.usuarioId,
        },
      });
      await this.auditar(tx, actor, 'informe.creado', informe.id, undefined, {
        codigo,
        asunto: informe.asunto,
        origen: informe.origen,
        carpetaNas,
      });
      return { id: informe.id, codigo };
    });
  }

  private async exigirActividad(tx: Transaccion, actividadId: string): Promise<void> {
    const actividad = await tx.actividadPlan.findFirst({
      where: { id: actividadId, eliminadoEn: null },
      select: { id: true },
    });
    if (!actividad) throw new ErrorDeValidacion({ actividadId: 'NO_EXISTE' });
  }

  /** Código con el patrón del origen: el consecutivo es el mayor del año más uno (RF-30). */
  private async generarCodigo(
    tx: Transaccion,
    origen: OrigenInforme,
    anio: number,
  ): Promise<string> {
    const configuracion = await tx.configuracionAuditoria.findUniqueOrThrow({ where: { id: 1 } });
    const patron =
      origen === 'INF'
        ? configuracion.patronCodigoInformeInf
        : configuracion.patronCodigoInformeInt;
    const prefijo = aplicarPatronCodigo(patron.split('{n}')[0] ?? '', anio, 0);
    // También se miran los eliminados: la columna `codigo` es única y no se reutiliza.
    const existentes = await tx.informeAuditoria.findMany({
      where: { codigo: { startsWith: prefijo } },
      select: { codigo: true },
    });
    return aplicarPatronCodigo(
      patron,
      anio,
      siguienteConsecutivo(
        patron,
        anio,
        existentes.map((informe) => informe.codigo),
      ),
    );
  }

  async actualizar(id: string, entrada: EntradaActualizarInforme, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe } = await this.cargarDelDueno(tx, id, actor);
      exigir(puedeModificarse(informe.estado as EstadoInforme));
      if (entrada.actividadId) await this.exigirActividad(tx, entrada.actividadId);
      const resultado = await tx.informeAuditoria.updateMany({
        where: { id, version: entrada.version, estado: informe.estado, eliminadoEn: null },
        data: {
          ...(entrada.asunto !== undefined ? { asunto: entrada.asunto } : {}),
          ...(entrada.actividadId !== undefined ? { actividadId: entrada.actividadId } : {}),
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (resultado.count === 0) throw conflictoDeVersion(informe.version);
      await this.auditar(
        tx,
        actor,
        'informe.actualizado',
        id,
        { asunto: informe.asunto, actividadId: informe.actividadId },
        {
          asunto: entrada.asunto ?? informe.asunto,
          actividadId:
            entrada.actividadId === undefined ? informe.actividadId : entrada.actividadId,
        },
      );
    });
  }

  /** Borrado lógico del borrador y, en cascada lógica, de sus hallazgos (05 §4.5). */
  async eliminar(id: string, motivo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe } = await this.cargarDelDueno(tx, id, actor);
      exigir(puedeModificarse(informe.estado as EstadoInforme));
      const ahora = this.reloj.ahora();
      await this.cambiarEstado(tx, informe, informe.estado, { eliminadoEn: ahora }, actor);
      const { count } = await tx.hallazgo.updateMany({
        where: { informeId: id, eliminadoEn: null },
        data: { eliminadoEn: ahora, actualizadoPor: actor.usuarioId },
      });
      await this.auditar(
        tx,
        actor,
        'informe.eliminado',
        id,
        { codigo: informe.codigo, estado: informe.estado },
        { motivo, hallazgosEliminados: count },
      );
    });
  }

  // ───── Revisión y emisión ─────

  async enviarARevision(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe, duenoEsJefatura } = await this.cargarDelDueno(tx, id, actor);
      exigir(puedeEnviarseARevision(informe.estado as EstadoInforme, duenoEsJefatura));
      await this.cambiarEstado(tx, informe, informe.estado, { estado: 'en_revision' }, actor);
      await this.auditar(
        tx,
        actor,
        'informe.enviado_a_revision',
        id,
        {
          estado: informe.estado,
        },
        { estado: 'en_revision' },
      );
      await this.avisos.avisarPorRegla(
        {
          regla: 'solicitud_aprobacion',
          para: { roles: ['jefatura_auditoria'] },
          detalle: `El informe ${informe.codigo} espera su revisión para emitirse.`,
          enlace: { texto: 'Revisar el informe', ruta: `/informes/${id}` },
        },
        tx,
      );
    });
  }

  async retirar(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe } = await this.cargarDelDueno(tx, id, actor);
      exigir(puedeRetirarse(informe.estado as EstadoInforme));
      await this.cambiarEstado(tx, informe, 'en_revision', { estado: 'borrador' }, actor);
      await this.auditar(
        tx,
        actor,
        'informe.retirado',
        id,
        { estado: 'en_revision' },
        {
          estado: 'borrador',
        },
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe ${informe.codigo}: retirado de revisión`,
          parrafos: [
            `${actor.nombreCompleto} retiró el informe ${informe.codigo} de la revisión y lo vuelve a preparar. Ya no necesita su revisión hasta que lo envíe de nuevo.`,
          ],
          para: { roles: ['jefatura_auditoria'], excluirUsuarioIds: [actor.usuarioId] },
          enlace: { texto: 'Ver el informe', ruta: `/informes/${id}` },
        },
        tx,
      );
    });
  }

  async devolver(id: string, nota: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe, esDueno } = await this.cargar(tx, id, actor);
      exigir(puedeDevolverse(informe.estado as EstadoInforme, esDueno));
      await this.cambiarEstado(
        tx,
        informe,
        'en_revision',
        { estado: 'devuelto', notaDevolucion: nota },
        actor,
      );
      await this.auditar(
        tx,
        actor,
        'informe.devuelto',
        id,
        { estado: 'en_revision' },
        {
          estado: 'devuelto',
          nota,
        },
      );
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe ${informe.codigo}: devuelto con observaciones`,
          parrafos: [
            `${actor.nombreCompleto} devolvió el informe ${informe.codigo}.`,
            `Observación: ${nota.trim()}`,
            'Corríjalo y vuelva a enviarlo a revisión.',
          ],
          para: { usuarioIds: [informe.creadoPor], excluirUsuarioIds: [actor.usuarioId] },
          enlace: { texto: 'Abrir el informe', ruta: `/informes/${id}` },
        },
        tx,
      );
    });
  }

  async emitir(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe, esDueno, duenoEsJefatura } = await this.cargar(tx, id, actor);
      const preparacion = await this.repositorio.preparacion(id, tx);
      exigir(
        puedeEmitirse({
          estado: informe.estado as EstadoInforme,
          duenoEsJefatura,
          actorEsDueno: esDueno,
          preparacion: {
            papelesTotal: preparacion.papelesTotal,
            papelesRevisados: preparacion.papelesRevisados,
            reunionRegistrada: preparacion.reunionCierre,
          },
        }),
      );
      await this.cambiarEstado(
        tx,
        informe,
        informe.estado,
        {
          estado: 'emitido',
          emitidoEn: this.reloj.ahora(),
          emitidoPor: actor.usuarioId,
          notaDevolucion: null,
        },
        actor,
      );

      // Se distribuye a la Gerencia y al órgano aprobador (con acuse) y se prepara la encuesta de cada área (RF-35).
      await tx.distribucionInforme.createMany({
        data: [
          { informeId: id, destinatario: 'gerencia' },
          { informeId: id, destinatario: 'organo_aprobador' },
        ],
        skipDuplicates: true,
      });
      const areas = await tx.hallazgo.findMany({
        where: { informeId: id, eliminadoEn: null },
        select: { cargoId: true },
        distinct: ['cargoId'],
      });
      await tx.encuesta.createMany({
        data: areas.map((area) => ({ informeId: id, cargoId: area.cargoId })),
        skipDuplicates: true,
      });
      await this.auditar(
        tx,
        actor,
        'informe.emitido',
        id,
        { estado: informe.estado },
        {
          estado: 'emitido',
          codigo: informe.codigo,
          areasConEncuesta: areas.length,
        },
      );

      // Cada área con hallazgos recibe el aviso para presentar su plan de acción (RF-70); la Gerencia y el
      // órgano aprobador reciben el informe para acusar recibo (RF-35).
      for (const area of areas) {
        await this.avisos.avisarPorRegla(
          {
            regla: 'informe_emitido',
            valores: { codigo: informe.codigo },
            para: { cargoId: area.cargoId },
            duenoId: informe.creadoPor,
            enlace: { texto: 'Responder los hallazgos', ruta: `/informes/${id}` },
            claveDeduplicacion: `informe_emitido:${id}:${informe.version}:${area.cargoId}`,
          },
          tx,
        );
      }
      await this.avisos.avisarDirecto(
        {
          asunto: `Informe ${informe.codigo}: confirme su recepción`,
          parrafos: [
            `Se emitió el informe de auditoría ${informe.codigo}. Ábralo en SIGAUD y confirme su recepción.`,
          ],
          para: { roles: ['gerencia', 'organo_aprobador'] },
          enlace: { texto: 'Ver el informe', ruta: `/informes/${id}` },
          claveDeduplicacion: `informe_acuse:${id}:${informe.version}`,
        },
        tx,
      );
    });
  }

  async revertirEmision(id: string, motivo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { informe } = await this.cargar(tx, id, actor);
      const conActividad = await tx.hallazgo.count({
        where: {
          informeId: id,
          eliminadoEn: null,
          OR: [{ estado: { not: 'esperando_respuesta' } }, { planesAccion: { some: {} } }],
        },
      });
      exigir(puedeRevertirseEmision(informe.estado as EstadoInforme, conActividad > 0));
      await this.cambiarEstado(
        tx,
        informe,
        'emitido',
        { estado: 'borrador', emitidoEn: null, emitidoPor: null },
        actor,
      );
      // Sin emisión no hay distribución ni encuesta: se vuelven a crear si se emite de nuevo.
      await tx.distribucionInforme.deleteMany({ where: { informeId: id } });
      await tx.encuesta.deleteMany({ where: { informeId: id } });
      await this.auditar(
        tx,
        actor,
        'informe.emision_revertida',
        id,
        { estado: 'emitido' },
        {
          estado: 'borrador',
          motivo,
        },
      );
      // Quienes recibieron el informe emitido deben saber que se retiró y por qué.
      const areas = await tx.hallazgo.findMany({
        where: { informeId: id, eliminadoEn: null },
        select: { cargoId: true },
        distinct: ['cargoId'],
      });
      const aviso = {
        asunto: `Informe ${informe.codigo}: se revirtió su emisión`,
        parrafos: [
          `${actor.nombreCompleto} revirtió la emisión del informe ${informe.codigo}; vuelve a borrador.`,
          `Motivo: ${motivo.trim()}`,
          'Los plazos para responder quedan sin efecto hasta que se emita de nuevo.',
        ],
        enlace: { texto: 'Ver el informe', ruta: `/informes/${id}` },
      };
      for (const area of areas) {
        await this.avisos.avisarDirecto({ ...aviso, para: { cargoId: area.cargoId } }, tx);
      }
      await this.avisos.avisarDirecto(
        {
          ...aviso,
          para: {
            roles: ['gerencia', 'organo_aprobador'],
            usuarioIds: [informe.creadoPor],
            excluirUsuarioIds: [actor.usuarioId],
          },
        },
        tx,
      );
    });
  }

  // ───── Acuse de recibo (RF-35) ─────

  /** Gerencia o el órgano aprobador confirman la recepción del informe emitido; repetirlo no cambia nada. */
  async darAcuse(id: string, actor: Actor): Promise<void> {
    const destinatario = actor.rolBase === 'gerencia' ? 'gerencia' : 'organo_aprobador';
    await this.prisma.$transaction(async (tx) => {
      const informe = await tx.informeAuditoria.findFirst({
        where: { id, eliminadoEn: null, estado: 'emitido' },
      });
      if (!informe) throw new ErrorNoEncontrado('El informe no existe');
      const { count } = await tx.distribucionInforme.updateMany({
        where: { informeId: id, destinatario, acuseEn: null },
        data: { acuseDadoPor: actor.usuarioId, acuseEn: this.reloj.ahora() },
      });
      if (count === 0) return;
      await this.auditar(tx, actor, 'informe.acuse_dado', id, undefined, {
        codigo: informe.codigo,
        destinatario,
      });
    });
  }

  // ───── Reunión de cierre (RF-33) ─────

  async registrarReunionCierre(
    id: string,
    entrada: EntradaReunionCierre,
    actor: Actor,
  ): Promise<void> {
    // Una reunión que aún no ocurrió no puede registrarse como realizada (evaluación del 7 dic 2026).
    const hoy = formatearFechaNegocio(
      fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria),
    );
    if (entrada.realizadaEl > hoy) {
      throw new ErrorDeValidacion({ realizadaEl: 'FECHA_FUTURA' });
    }
    await this.prisma.$transaction(async (tx) => {
      const { informe } = await this.cargarDelDueno(tx, id, actor);
      if (informe.estado === 'emitido') {
        throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'El informe ya fue emitido', {
          estadoActual: informe.estado,
        });
      }
      const datos = {
        realizadaEl: new Date(`${entrada.realizadaEl}T00:00:00.000Z`),
        numeroActa: entrada.numeroActa,
        asistentes: entrada.asistentes,
        respuestaEscrita: entrada.respuestaEscrita,
      };
      const antes = await tx.reunionCierre.findUnique({ where: { informeId: id } });
      await tx.reunionCierre.upsert({
        where: { informeId: id },
        create: { informeId: id, ...datos },
        update: datos,
      });
      await this.auditar(
        tx,
        actor,
        'informe.reunion_cierre_registrada',
        id,
        antes ? { numeroActa: antes.numeroActa } : undefined,
        { numeroActa: entrada.numeroActa, realizadaEl: entrada.realizadaEl },
      );
    });
  }

  // ───── Apoyo ─────

  /** Informe vigente con la relación del actor: es el dueño o no, y si su dueño es de la Jefatura. */
  private async cargar(tx: Transaccion, id: string, actor: Actor): Promise<InformeCargado> {
    const informe = await tx.informeAuditoria.findFirst({ where: { id, eliminadoEn: null } });
    if (!informe) throw new ErrorNoEncontrado('El informe no existe');
    return {
      informe,
      esDueno: informe.creadoPor !== null && informe.creadoPor === actor.usuarioId,
      duenoEsJefatura: await this.repositorio.esJefatura(informe.creadoPor, tx),
    };
  }

  /** Quien modifica o envía el informe es su dueño (Q-10); los demás roles solo lo consultan. */
  private async cargarDelDueno(tx: Transaccion, id: string, actor: Actor): Promise<InformeCargado> {
    const cargado = await this.cargar(tx, id, actor);
    if (!cargado.esDueno) {
      throw new ErrorProhibido('PROHIBIDO', 'Solo quien registró el informe puede hacerlo');
    }
    return cargado;
  }

  private async cambiarEstado(
    tx: Transaccion,
    informe: InformeAuditoria,
    desde: string,
    datos: Prisma.InformeAuditoriaUpdateManyMutationInput,
    actor: Actor,
  ): Promise<void> {
    const resultado = await tx.informeAuditoria.updateMany({
      where: { id: informe.id, estado: desde, eliminadoEn: null },
      data: { ...datos, version: { increment: 1 }, actualizadoPor: actor.usuarioId },
    });
    if (resultado.count === 0) {
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'Otra persona cambió el estado del informe; recargue para ver los cambios',
      );
    }
  }

  private auditar(
    cliente: ClienteBaseDatos,
    actor: Actor,
    accion: string,
    informeId: string,
    antes: unknown,
    despues: unknown,
  ): Promise<void> {
    return this.bitacora.registrar(
      { accion, entidad: 'informes_auditoria', entidadId: informeId, antes, despues, actor },
      cliente,
    );
  }
}
