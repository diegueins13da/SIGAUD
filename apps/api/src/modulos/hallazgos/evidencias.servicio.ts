import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { EntradaAgregarEnlacePapel, EstadoEntregable, EstadoHallazgo } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeConflicto, ErrorDeNegocio, ErrorNoEncontrado } from '../../comun/errores.js';
import {
  nombreBaseDeEvidencia,
  nombreEnDisco,
  puedeCargarseEvidencia,
  puedeEnviarseEvidencias,
  puedeQuitarseEvidencia,
  puedeRegistrarseAvance,
  puedeRetirarseEnvio,
  siguienteVersion,
  type ResultadoEvidencia,
} from '../../dominio/evidencia.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { AlmacenamientoServicio } from '../archivos/almacenamiento.servicio.js';
import { nombreSeguro } from '../archivos/nombres-archivo.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { AvisoAprobacionServicio } from './aviso-aprobacion.servicio.js';
import type { ArchivoSubido } from '../informes/papeles-trabajo.servicio.js';

type Transaccion = Prisma.TransactionClient;

const exigir = (resultado: ResultadoEvidencia): void => {
  if (resultado.permitido) return;
  switch (resultado.rechazo.codigo) {
    case 'EVIDENCIA_BLOQUEADA':
      throw new ErrorDeNegocio(
        'EVIDENCIA_BLOQUEADA',
        'El entregable ya está aprobado: sus evidencias no se pueden modificar',
      );
    case 'EVIDENCIA_REQUERIDA':
      throw new ErrorDeNegocio(
        'EVIDENCIA_REQUERIDA',
        'Suba al menos una evidencia antes de enviar',
      );
    case 'TRANSICION_INVALIDA':
      throw new ErrorDeConflicto(
        'TRANSICION_INVALIDA',
        `El hallazgo está en estado ${resultado.rechazo.estadoHallazgo}`,
        { estadoActual: resultado.rechazo.estadoHallazgo },
      );
  }
};

export interface EvidenciaSubida {
  readonly id: string;
  readonly version: number;
  readonly sha256: string | null;
}

/**
 * Avance y evidencias del área auditada (RF-45, RF-46, F-06). Solo el titular o suplente vigente del área
 * actúa, con el plan aprobado. Cada evidencia guarda su huella SHA-256; si se sube un nombre ya usado se guarda
 * como una versión nueva sin borrar la anterior. Enviar pasa el hallazgo a `evidencia_por_validar_auditor` y
 * retirar lo devuelve a `en_curso` mientras nadie lo revise. La revisión y el cierre llegan con T-510.
 */
@Injectable()
export class EvidenciasServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly avisosAprobacion: AvisoAprobacionServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly almacenamiento: AlmacenamientoServicio,
  ) {}

  // ───── Avance ─────

  async registrarAvance(id: string, porcentaje: number, actor: Actor): Promise<void> {
    const cargos = await this.alcance.cargosDelActor(actor);
    await this.prisma.$transaction(async (tx) => {
      const hallazgo = await this.cargar(tx, id, cargos);
      exigir(puedeRegistrarseAvance(hallazgo.estado as EstadoHallazgo));
      if (hallazgo.porcentajeAvance === porcentaje) return;
      await tx.hallazgo.update({
        where: { id },
        data: {
          porcentajeAvance: porcentaje,
          version: { increment: 1 },
          actualizadoPor: actor.usuarioId,
        },
      });
      await this.evento(tx, id, actor, 'avance_actualizado', {
        antes: hallazgo.porcentajeAvance,
        despues: porcentaje,
      });
      await this.auditar(
        tx,
        actor,
        'hallazgo.avance_actualizado',
        id,
        {
          porcentajeAvance: hallazgo.porcentajeAvance,
        },
        { porcentajeAvance: porcentaje },
      );
    });
  }

  // ───── Evidencias ─────

  /** Guarda un archivo como evidencia en `03_Evidencias/<hallazgo>` del informe, con su versión. */
  async subirArchivo(id: string, archivo: ArchivoSubido, actor: Actor): Promise<EvidenciaSubida> {
    const cargos = await this.alcance.cargosDelActor(actor);
    const { hallazgo, entregable, informe } = await this.prepararCarga(id, cargos);
    const nombre = nombreSeguro(archivo.nombreOriginal);
    const nombreBase = nombreBaseDeEvidencia(nombre);
    const version = siguienteVersion(nombreBase, await this.versionesDe(entregable.id));

    const base = await this.almacenamiento.asegurarCarpetaDeInforme(
      informe.carpetaNas,
      informe.creadoEn.getUTCFullYear(),
      informe.codigo,
    );
    if (informe.carpetaNas === null) {
      await this.prisma.informeAuditoria.update({
        where: { id: informe.id },
        data: { carpetaNas: base },
      });
    }
    const guardado = await this.almacenamiento.guardar({
      flujo: archivo.flujo,
      nombreOriginal: nombreEnDisco(nombre, version),
      carpetaRelativa: this.almacenamiento.carpetaDeEvidencias(base, hallazgo.codigo),
      creadoPor: actor.usuarioId,
      ...(archivo.fueTruncado ? { fueTruncado: archivo.fueTruncado } : {}),
    });
    try {
      return await this.prisma.$transaction(async (tx) => {
        const evidencia = await tx.evidencia.create({
          data: {
            entregableId: entregable.id,
            tipo: 'nas',
            archivoId: guardado.id,
            nombreMostrado: nombre,
            nombreBase,
            version,
            sha256: guardado.sha256,
            tamanoBytes: guardado.tamanoBytes,
            subidoPor: actor.usuarioId,
          },
        });
        await this.registrarSubida(tx, id, actor, evidencia.id, nombre, version, guardado.sha256);
        return { id: evidencia.id, version, sha256: guardado.sha256 };
      });
    } catch (error) {
      await this.almacenamiento.descartar(guardado.id);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorDeConflicto(
          'DUPLICADO',
          'Otra persona subió esa misma evidencia al mismo tiempo; vuelva a intentarlo',
        );
      }
      throw error;
    }
  }

  /** Registra un enlace de SharePoint como evidencia: solo se guarda la dirección, validada. */
  async agregarEnlace(
    id: string,
    entrada: EntradaAgregarEnlacePapel,
    actor: Actor,
  ): Promise<EvidenciaSubida> {
    const cargos = await this.alcance.cargosDelActor(actor);
    const { entregable } = await this.prepararCarga(id, cargos);
    await this.almacenamiento.validarEnlace(entrada.url);
    const nombreBase = nombreBaseDeEvidencia(entrada.nombre);
    const version = siguienteVersion(nombreBase, await this.versionesDe(entregable.id));
    try {
      return await this.prisma.$transaction(async (tx) => {
        const evidencia = await tx.evidencia.create({
          data: {
            entregableId: entregable.id,
            tipo: 'sharepoint',
            url: entrada.url,
            nombreMostrado: entrada.nombre,
            nombreBase,
            version,
            subidoPor: actor.usuarioId,
          },
        });
        await this.registrarSubida(tx, id, actor, evidencia.id, entrada.nombre, version, null);
        return { id: evidencia.id, version, sha256: null };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorDeConflicto(
          'DUPLICADO',
          'Otra persona subió esa misma evidencia al mismo tiempo; vuelva a intentarlo',
        );
      }
      throw error;
    }
  }

  /** Quita una evidencia (borrado lógico; el archivo se conserva) mientras el entregable no esté aprobado. */
  async quitar(evidenciaId: string, actor: Actor): Promise<void> {
    const cargos = await this.alcance.cargosDelActor(actor);
    await this.prisma.$transaction(async (tx) => {
      const evidencia = await tx.evidencia.findFirst({
        where: { id: evidenciaId, eliminadoEn: null },
        include: { entregable: { select: { hallazgoId: true, estado: true } } },
      });
      if (!evidencia) throw new ErrorNoEncontrado('La evidencia no existe');
      const hallazgo = await this.cargar(tx, evidencia.entregable.hallazgoId, cargos);
      exigir(
        puedeQuitarseEvidencia({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          estadoEntregable: evidencia.entregable.estado as EstadoEntregable,
        }),
      );
      await tx.evidencia.update({ where: { id: evidenciaId }, data: { eliminadoEn: new Date() } });
      await this.evento(tx, hallazgo.id, actor, 'evidencia_quitada', {
        nombre: evidencia.nombreMostrado,
        version: evidencia.version,
      });
      await this.auditar(tx, actor, 'evidencia.quitada', hallazgo.id, undefined, {
        nombre: evidencia.nombreMostrado,
        version: evidencia.version,
      });
    });
  }

  // ───── Envío a revisión ─────

  async enviar(id: string, actor: Actor): Promise<void> {
    const cargos = await this.alcance.cargosDelActor(actor);
    await this.prisma.$transaction(async (tx) => {
      const hallazgo = await this.cargar(tx, id, cargos);
      const entregable = await this.entregableDe(tx, id);
      const cantidad = await tx.evidencia.count({
        where: { entregableId: entregable.id, eliminadoEn: null },
      });
      exigir(
        puedeEnviarseEvidencias({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          estadoEntregable: entregable.estado as EstadoEntregable,
          cantidadEvidencias: cantidad,
        }),
      );
      await tx.entregableHallazgo.update({
        where: { id: entregable.id },
        data: { estado: 'enviado', notaDevolucion: null },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'evidencia_por_validar_auditor', actor);
      await this.evento(tx, id, actor, 'evidencias_enviadas', { cantidad });
      await this.auditar(tx, actor, 'hallazgo.evidencias_enviadas', id, undefined, {
        estado: 'evidencia_por_validar_auditor',
        cantidad,
      });
      await this.avisosAprobacion.solicitar(
        tx,
        id,
        'dueno',
        'el área envió las evidencias y esperan su validación.',
      );
    });
  }

  async retirar(id: string, actor: Actor): Promise<void> {
    const cargos = await this.alcance.cargosDelActor(actor);
    await this.prisma.$transaction(async (tx) => {
      const hallazgo = await this.cargar(tx, id, cargos);
      const entregable = await this.entregableDe(tx, id);
      exigir(
        puedeRetirarseEnvio({
          estadoHallazgo: hallazgo.estado as EstadoHallazgo,
          estadoEntregable: entregable.estado as EstadoEntregable,
        }),
      );
      await tx.entregableHallazgo.update({
        where: { id: entregable.id },
        data: { estado: 'en_preparacion' },
      });
      await this.cambiarEstado(tx, id, hallazgo.estado, 'en_curso', actor);
      await this.evento(tx, id, actor, 'envio_retirado', {});
      await this.auditar(tx, actor, 'hallazgo.envio_retirado', id, undefined, {
        estado: 'en_curso',
      });
    });
  }

  // ───── Apoyo ─────

  /** Hallazgo vigente de un informe emitido y de un área de la persona; si no, responde como si no existiera. */
  private async cargar(tx: Transaccion, id: string, cargos: readonly string[]) {
    const hallazgo = await tx.hallazgo.findFirst({
      where: {
        id,
        eliminadoEn: null,
        cargoId: { in: [...cargos] },
        informe: { estado: 'emitido', eliminadoEn: null },
      },
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    return hallazgo;
  }

  private async entregableDe(tx: Transaccion, hallazgoId: string) {
    const entregable = await tx.entregableHallazgo.findUnique({ where: { hallazgoId } });
    if (!entregable) throw new ErrorNoEncontrado('El hallazgo no tiene un entregable esperado');
    return entregable;
  }

  /** Valida que se pueda cargar ahora y devuelve lo necesario para guardar el archivo. */
  private async prepararCarga(id: string, cargos: readonly string[]) {
    const hallazgo = await this.cargar(this.prisma, id, cargos);
    const entregable = await this.entregableDe(this.prisma, id);
    exigir(
      puedeCargarseEvidencia({
        estadoHallazgo: hallazgo.estado as EstadoHallazgo,
        estadoEntregable: entregable.estado as EstadoEntregable,
      }),
    );
    const informe = await this.prisma.informeAuditoria.findUniqueOrThrow({
      where: { id: hallazgo.informeId },
      select: { id: true, codigo: true, carpetaNas: true, creadoEn: true },
    });
    return { hallazgo, entregable, informe };
  }

  /** Versiones ya usadas, incluidas las evidencias quitadas: un número de versión no se reutiliza. */
  private versionesDe(entregableId: string) {
    return this.prisma.evidencia.findMany({
      where: { entregableId },
      select: { nombreBase: true, version: true },
    });
  }

  private async registrarSubida(
    tx: Transaccion,
    hallazgoId: string,
    actor: Actor,
    evidenciaId: string,
    nombre: string,
    version: number,
    sha256: string | null,
  ): Promise<void> {
    await this.evento(tx, hallazgoId, actor, 'evidencia_subida', { nombre, version });
    await this.auditar(tx, actor, 'evidencia.subida', hallazgoId, undefined, {
      evidenciaId,
      nombre,
      version,
      sha256,
    });
  }

  /** Cambia el estado solo si nadie lo cambió antes; así dos acciones simultáneas no se pisan. */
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
