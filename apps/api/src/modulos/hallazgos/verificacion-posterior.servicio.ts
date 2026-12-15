import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  EntradaRegistrarVerificacion,
  EstadoHallazgo,
  RespuestaVerificacion,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import { esDueno } from '../../dominio/propiedad.js';
import {
  codigoDeReincidencia,
  puedeRegistrarseVerificacion,
  type ResultadoRegistro,
} from '../../dominio/verificacion-posterior.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoResponsableServicio } from './aviso-responsable.servicio.js';

type Transaccion = Prisma.TransactionClient;

const exigir = (resultado: ResultadoRegistro): void => {
  if (resultado.permitido) return;
  switch (resultado.rechazo.codigo) {
    case 'MOTIVO_REQUERIDO':
      throw new ErrorDeNegocio('MOTIVO_REQUERIDO', 'Indique lo que se encontró en la verificación');
    case 'NO_CORRESPONDE':
      throw new ErrorProhibido(
        'PROHIBIDO',
        'La verificación posterior la registra el auditor que levantó el hallazgo',
      );
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        'El hallazgo no tiene una verificación posterior por registrar',
        { estadoActual: resultado.rechazo.estadoActual },
      );
  }
};

/**
 * Verificación posterior y reincidencia (RF-49, F-08, CA-08.1). El auditor dueño registra «implementación
 * confirmada» o «reincidente». Una reincidencia crea un hallazgo nuevo de riesgo alto en el mismo informe y
 * para la misma área, con el código `<original>-R`, vinculado al original; nace esperando la respuesta del
 * área, que recibe un aviso. El hallazgo original sigue `completado`.
 */
@Injectable()
export class VerificacionPosteriorServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisos: AvisoResponsableServicio,
  ) {}

  async registrar(
    id: string,
    entrada: EntradaRegistrarVerificacion,
    actor: Actor,
  ): Promise<RespuestaVerificacion> {
    return this.prisma.$transaction(async (tx) => {
      const hallazgo = await tx.hallazgo.findFirst({
        where: { id, eliminadoEn: null, informe: { estado: 'emitido', eliminadoEn: null } },
        include: { entregable: { select: { descripcion: true } } },
      });
      if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
      const verificacion = await tx.verificacionPosterior.findUnique({ where: { hallazgoId: id } });
      exigir(
        puedeRegistrarseVerificacion({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          verificacionPendiente: verificacion !== null && verificacion.resultado === null,
          actorEsDueno: esDueno(actor, { duenoId: hallazgo.levantadoPor }),
          resultado: entrada.resultado,
          nota: entrada.nota,
        }),
      );
      if (!verificacion) throw new ErrorNoEncontrado('El hallazgo no tiene una verificación');
      const nota = entrada.nota?.trim() ?? '';

      let nuevo: { id: string; codigo: string } | null = null;
      if (entrada.resultado === 'reincidente') {
        const usados = await tx.hallazgo.findMany({
          where: { codigo: { startsWith: `${hallazgo.codigo}-R` } },
          select: { codigo: true },
        });
        const codigo = codigoDeReincidencia(
          hallazgo.codigo,
          usados.map((fila) => fila.codigo),
        );
        // La reincidencia la responde el responsable vigente del área, no el de la verificación anterior (ADR-090).
        const responsable = await tx.titularCargo.findFirst({
          where: { cargoId: hallazgo.cargoId, hasta: null },
          orderBy: { desde: 'desc' },
          select: { id: true },
        });
        const creado = await tx.hallazgo.create({
          data: {
            codigo,
            informeId: hallazgo.informeId,
            origen: hallazgo.origen,
            titulo: `Reincidencia: ${hallazgo.titulo}`.slice(0, 300),
            // Lo que se encontró en la verificación es la condición del hallazgo nuevo.
            condicion: nota,
            criterio: hallazgo.criterio,
            causaRaiz: hallazgo.causaRaiz,
            recomendacion: hallazgo.recomendacion,
            riesgo: 'alto',
            cargoId: hallazgo.cargoId,
            titularId: responsable?.id ?? null,
            levantadoPor: hallazgo.levantadoPor,
            nombreLevantadoPor: hallazgo.nombreLevantadoPor,
            reincidenciaDeId: hallazgo.id,
            creadoPor: actor.usuarioId,
            actualizadoPor: actor.usuarioId,
            entregable: {
              create: {
                descripcion:
                  hallazgo.entregable?.descripcion ?? 'Evidencia de la corrección del hallazgo',
              },
            },
          },
        });
        nuevo = { id: creado.id, codigo };
        await this.evento(tx, creado.id, actor, 'creado', {
          codigo,
          reincidenciaDe: hallazgo.codigo,
        });
        await this.auditar(tx, actor, 'hallazgo.creado', creado.id, undefined, {
          codigo,
          informe: hallazgo.informeId,
          reincidenciaDe: hallazgo.codigo,
        });
        await this.avisos.avisar(
          tx,
          hallazgo.cargoId,
          `Reincidencia del hallazgo ${hallazgo.codigo}`,
          `En la verificación posterior se encontró que el hallazgo ${hallazgo.codigo} (${hallazgo.titulo}) reincide. Se registró el hallazgo ${codigo}: responda con su plan de acción.`,
        );
      }

      const { count } = await tx.verificacionPosterior.updateMany({
        where: { id: verificacion.id, resultado: null },
        data: {
          resultado: entrada.resultado,
          nota: nota === '' ? null : nota,
          verificadoPor: actor.usuarioId,
          verificadoEn: new Date(),
          ...(nuevo ? { hallazgoNuevoId: nuevo.id } : {}),
        },
      });
      if (count === 0) {
        throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'La verificación ya fue registrada');
      }
      await this.evento(tx, id, actor, 'verificacion_registrada', {
        resultado: entrada.resultado,
        hallazgoNuevo: nuevo?.codigo ?? null,
      });
      await this.auditar(tx, actor, 'hallazgo.verificacion_registrada', id, undefined, {
        resultado: entrada.resultado,
        nota: nota === '' ? null : nota,
        hallazgoNuevo: nuevo?.codigo ?? null,
      });
      return { hallazgoNuevo: nuevo };
    });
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
