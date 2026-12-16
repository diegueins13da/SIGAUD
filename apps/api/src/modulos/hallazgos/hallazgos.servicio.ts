import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  EntradaActualizarHallazgo,
  EntradaCrearHallazgo,
  EstadoHallazgo,
  EstadoInforme,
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
import { Reloj } from '../../comun/reloj.js';
import {
  codigoDeHallazgo,
  puedeCargarseHallazgo,
  puedeModificarseHallazgo,
  siguienteNumeroDeHallazgo,
  type RechazoHallazgo,
  type ResultadoHallazgo,
} from '../../dominio/hallazgo.js';
import { esDueno } from '../../dominio/propiedad.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoResponsableServicio } from './aviso-responsable.servicio.js';

type Transaccion = Prisma.TransactionClient;

const INTENTOS_DE_CODIGO = 5;

function lanzarRechazo(rechazo: RechazoHallazgo): never {
  if (rechazo.codigo === 'HALLAZGO_CON_ACTIVIDAD') {
    throw new ErrorDeNegocio(
      'HALLAZGO_CON_ACTIVIDAD',
      'El responsable ya registró plan o avance: el hallazgo no se puede modificar',
      { estadoHallazgo: rechazo.estadoHallazgo },
    );
  }
  throw new ErrorDeConflicto(
    'TRANSICION_INVALIDA',
    `El informe está en estado ${rechazo.estadoInforme}`,
    { estadoInforme: rechazo.estadoInforme },
  );
}

const exigir = (resultado: ResultadoHallazgo): boolean => {
  if (!resultado.permitido) lanzarRechazo(resultado.rechazo);
  return resultado.avisarAlResponsable;
};

const esDuplicadoDeCodigo = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002' &&
  JSON.stringify(error.meta?.target ?? '').includes('codigo');

/** Campos de texto del hallazgo que se pueden editar, con su nombre en la historia del hallazgo. */
const CAMPOS_EDITABLES = [
  'titulo',
  'condicion',
  'criterio',
  'causaRaiz',
  'recomendacion',
  'riesgo',
  'cargoId',
] as const;

/**
 * Cargar, editar y eliminar hallazgos (RF-40, RF-51). Lo hace su dueño, quien lo levantó. Después de emitir
 * el informe solo se puede si el responsable no registró nada, y entonces se le avisa. Todo deja su evento
 * en el historial del hallazgo (solo inserción) y su renglón en la bitácora. Las respuestas, el plan, las
 * evidencias y el cierre llegan con T-507 a T-512.
 */
@Injectable()
export class HallazgosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisos: AvisoResponsableServicio,
    private readonly reloj: Reloj,
  ) {}

  async crear(
    entrada: EntradaCrearHallazgo,
    actor: Actor,
  ): Promise<{ id: string; codigo: string }> {
    for (let intento = 1; ; intento++) {
      try {
        return await this.crearUnaVez(entrada, actor);
      } catch (error) {
        // Dos hallazgos cargados a la vez pueden calcular el mismo número: se recalcula.
        if (esDuplicadoDeCodigo(error) && intento < INTENTOS_DE_CODIGO) continue;
        throw error;
      }
    }
  }

  private async crearUnaVez(
    entrada: EntradaCrearHallazgo,
    actor: Actor,
  ): Promise<{ id: string; codigo: string }> {
    return this.prisma.$transaction(async (tx) => {
      const informe = await tx.informeAuditoria.findFirst({
        where: { id: entrada.informeId, eliminadoEn: null },
      });
      if (!informe) throw new ErrorDeValidacion({ informeId: 'NO_EXISTE' });
      if (!esDueno(actor, { duenoId: informe.creadoPor })) {
        throw new ErrorProhibido('PROHIBIDO', 'Solo quien registró el informe carga sus hallazgos');
      }
      exigir(puedeCargarseHallazgo(informe.estado as EstadoInforme));
      await this.exigirCargo(tx, entrada.cargoId);

      // También se miran los eliminados: el código es único y no se reutiliza.
      const usados = await tx.hallazgo.findMany({
        where: { informeId: informe.id },
        select: { codigo: true },
      });
      const codigo = codigoDeHallazgo(
        informe.codigo,
        siguienteNumeroDeHallazgo(
          informe.codigo,
          usados.map((hallazgo) => hallazgo.codigo),
        ),
      );
      // El responsable que responde por el hallazgo es el vigente del área al levantarlo (ADR-090).
      const responsable = await tx.titularCargo.findFirst({
        where: { cargoId: entrada.cargoId, hasta: null },
        orderBy: { desde: 'desc' },
        select: { id: true },
      });
      const hallazgo = await tx.hallazgo.create({
        data: {
          codigo,
          informeId: informe.id,
          origen: informe.origen,
          titulo: entrada.titulo,
          condicion: entrada.condicion,
          criterio: entrada.criterio,
          causaRaiz: entrada.causaRaiz,
          recomendacion: entrada.recomendacion,
          riesgo: entrada.riesgo,
          cargoId: entrada.cargoId,
          titularId: responsable?.id ?? null,
          levantadoPor: actor.usuarioId,
          nombreLevantadoPor: actor.nombreCompleto,
          creadoPor: actor.usuarioId,
          actualizadoPor: actor.usuarioId,
          entregable: { create: { descripcion: entrada.entregable } },
        },
      });
      await this.evento(tx, hallazgo.id, actor, 'creado', { codigo, riesgo: entrada.riesgo });
      await this.auditar(tx, actor, 'hallazgo.creado', hallazgo.id, undefined, {
        codigo,
        informe: informe.codigo,
        riesgo: entrada.riesgo,
      });
      return { id: hallazgo.id, codigo };
    });
  }

  async actualizar(id: string, entrada: EntradaActualizarHallazgo, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const hallazgo = await this.cargarDelDueno(tx, id, actor);
      const avisar = exigir(
        puedeModificarseHallazgo({
          estadoInforme: hallazgo.informe.estado as EstadoInforme,
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
        }),
      );
      if (entrada.cargoId !== undefined) await this.exigirCargo(tx, entrada.cargoId);

      const cambios: Prisma.HallazgoUpdateManyMutationInput & { cargoId?: string } = {};
      const antes: Record<string, unknown> = {};
      const despues: Record<string, unknown> = {};
      for (const campo of CAMPOS_EDITABLES) {
        // eslint-disable-next-line security/detect-object-injection -- `campo` sale de una lista fija del código
        const nuevo = entrada[campo];
        // eslint-disable-next-line security/detect-object-injection -- `campo` sale de una lista fija del código
        const actual = hallazgo[campo];
        if (nuevo === undefined || nuevo === actual) continue;
        // eslint-disable-next-line security/detect-object-injection -- ídem
        (cambios as Record<string, unknown>)[campo] = nuevo;
        // eslint-disable-next-line security/detect-object-injection -- ídem
        antes[campo] = actual;
        // eslint-disable-next-line security/detect-object-injection -- ídem
        despues[campo] = nuevo;
      }
      const entregableCambia =
        entrada.entregable !== undefined && entrada.entregable !== hallazgo.entregable?.descripcion;
      if (entregableCambia) {
        antes.entregable = hallazgo.entregable?.descripcion ?? null;
        despues.entregable = entrada.entregable;
      }

      // Sin cambios reales no se toca nada: ni versión, ni historial, ni aviso.
      if (Object.keys(despues).length === 0) return;

      const resultado = await tx.hallazgo.updateMany({
        where: { id, version: entrada.version, eliminadoEn: null },
        data: { ...cambios, version: { increment: 1 }, actualizadoPor: actor.usuarioId },
      });
      if (resultado.count === 0) throw conflictoDeVersion(hallazgo.version);
      if (entregableCambia && entrada.entregable !== undefined) {
        await tx.entregableHallazgo.upsert({
          where: { hallazgoId: id },
          create: { hallazgoId: id, descripcion: entrada.entregable },
          update: { descripcion: entrada.entregable },
        });
      }
      const campos = Object.keys(despues);

      await this.evento(tx, id, actor, 'editado', { campos, avisoAlResponsable: avisar });
      await this.auditar(tx, actor, 'hallazgo.actualizado', id, antes, despues);
      if (avisar) {
        await this.avisos.avisar(
          tx,
          hallazgo.cargoId,
          `Se modificó el hallazgo ${hallazgo.codigo}`,
          `El auditor modificó el hallazgo ${hallazgo.codigo} (${hallazgo.titulo}) del informe ${hallazgo.informe.codigo}. Revise sus datos antes de responder.`,
        );
      }
    });
  }

  /** Borrado lógico con el motivo (AGENTS regla 5). */
  async eliminar(id: string, motivo: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const hallazgo = await this.cargarDelDueno(tx, id, actor);
      const avisar = exigir(
        puedeModificarseHallazgo({
          estadoInforme: hallazgo.informe.estado as EstadoInforme,
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
        }),
      );
      const { count } = await tx.hallazgo.updateMany({
        where: { id, eliminadoEn: null },
        data: {
          eliminadoEn: this.reloj.ahora(),
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      if (count === 0) throw new ErrorNoEncontrado('El hallazgo no existe');
      await this.evento(tx, id, actor, 'eliminado', { motivo, avisoAlResponsable: avisar });
      await this.auditar(
        tx,
        actor,
        'hallazgo.eliminado',
        id,
        { codigo: hallazgo.codigo, estado: hallazgo.estado },
        { motivo },
      );
      if (avisar) {
        await this.avisos.avisar(
          tx,
          hallazgo.cargoId,
          `Se eliminó el hallazgo ${hallazgo.codigo}`,
          `El auditor eliminó el hallazgo ${hallazgo.codigo} (${hallazgo.titulo}) del informe ${hallazgo.informe.codigo}. Motivo: ${motivo}`,
        );
      }
    });
  }

  // ───── Apoyo ─────

  /** El hallazgo vigente; solo su dueño (quien lo levantó) lo modifica (Q-10). */
  private async cargarDelDueno(tx: Transaccion, id: string, actor: Actor) {
    const hallazgo = await tx.hallazgo.findFirst({
      where: { id, eliminadoEn: null, informe: { eliminadoEn: null } },
      include: {
        informe: { select: { codigo: true, estado: true } },
        entregable: { select: { descripcion: true } },
      },
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    if (!esDueno(actor, { duenoId: hallazgo.levantadoPor })) {
      throw new ErrorProhibido('PROHIBIDO', 'Solo quien levantó el hallazgo puede modificarlo');
    }
    return hallazgo;
  }

  private async exigirCargo(tx: Transaccion, cargoId: string): Promise<void> {
    const cargo = await tx.cargo.findFirst({
      where: { id: cargoId, eliminadoEn: null },
      select: { id: true, usaParaHallazgos: true },
    });
    if (!cargo) throw new ErrorDeValidacion({ cargoId: 'NO_EXISTE' });
    // Un área apagada no recibe hallazgos nuevos ni reasignados; los que ya tiene no cambian.
    if (!cargo.usaParaHallazgos) {
      throw new ErrorDeNegocio(
        'AREA_NO_USA_HALLAZGOS',
        'Esa área no recibe hallazgos. Actívela en Áreas para asignarla',
      );
    }
    // Toda área tiene un responsable (ADR-091): sin titular vigente no recibe hallazgos.
    const responsable = await tx.titularCargo.findFirst({
      where: { cargoId, hasta: null },
      select: { id: true },
    });
    if (!responsable) {
      throw new ErrorDeNegocio(
        'AREA_SIN_RESPONSABLE',
        'Esa área no tiene responsable. Asígnele un responsable en Áreas antes de asignarle hallazgos',
      );
    }
  }

  private evento(
    tx: Transaccion,
    hallazgoId: string,
    actor: Actor,
    tipo: string,
    datos: Prisma.InputJsonObject,
  ) {
    return tx.eventoHallazgo.create({
      data: {
        hallazgoId,
        actorId: actor.usuarioId,
        nombreActor: actor.nombreCompleto,
        tipo,
        datos,
      },
    });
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
