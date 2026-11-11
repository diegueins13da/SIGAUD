import { Injectable } from '@nestjs/common';
import type { PapelTrabajo } from '@prisma/client';
import type { EntradaAgregarEnlacePapel } from '@sigaud/shared';
import type { Readable } from 'node:stream';
import type { Actor } from '../../comun/actor.js';
import {
  ErrorDeConflicto,
  ErrorDeNegocio,
  ErrorNoEncontrado,
  ErrorProhibido,
} from '../../comun/errores.js';
import { puedeQuitarsePapel, puedeRevisarsePapel } from '../../dominio/informe.js';
import {
  AlmacenamientoServicio,
  CARPETA_PAPELES_TRABAJO,
} from '../archivos/almacenamiento.servicio.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { InformesRepositorio } from './informes.repositorio.js';

export interface ArchivoSubido {
  readonly flujo: Readable;
  readonly nombreOriginal: string;
  readonly fueTruncado?: () => boolean;
}

/**
 * Papeles de trabajo del informe (RF-32): archivos en el NAS o enlaces de SharePoint. La Jefatura da el
 * visto bueno; un papel con visto bueno no se quita. Mientras el informe no esté emitido se pueden cargar
 * y quitar papeles; después, el expediente queda cerrado.
 */
@Injectable()
export class PapelesTrabajoServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly repositorio: InformesRepositorio,
    private readonly almacenamiento: AlmacenamientoServicio,
  ) {}

  /** Guarda un archivo en `02_Papeles de trabajo` del informe y lo registra como papel. */
  async subirArchivo(informeId: string, archivo: ArchivoSubido, actor: Actor): Promise<string> {
    const informe = await this.informeAbierto(informeId, actor);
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
      nombreOriginal: archivo.nombreOriginal,
      carpetaRelativa: `${base}/${CARPETA_PAPELES_TRABAJO}`,
      creadoPor: actor.usuarioId,
      ...(archivo.fueTruncado ? { fueTruncado: archivo.fueTruncado } : {}),
    });
    try {
      return await this.prisma.$transaction(async (tx) => {
        const papel = await tx.papelTrabajo.create({
          data: {
            informeId,
            nombre: guardado.nombreOriginal,
            tipo: 'nas',
            archivoId: guardado.id,
            subidoPor: actor.usuarioId,
          },
        });
        await this.auditar(tx, actor, 'papel_trabajo.subido', papel.id, undefined, {
          informe: informe.codigo,
          nombre: guardado.nombreOriginal,
          sha256: guardado.sha256,
          tamanoBytes: Number(guardado.tamanoBytes),
        });
        return papel.id;
      });
    } catch (error) {
      await this.almacenamiento.descartar(guardado.id);
      throw error;
    }
  }

  /** Registra un enlace de SharePoint: solo se guarda la dirección, validada contra los dominios permitidos. */
  async agregarEnlace(
    informeId: string,
    entrada: EntradaAgregarEnlacePapel,
    actor: Actor,
  ): Promise<string> {
    const informe = await this.informeAbierto(informeId, actor);
    await this.almacenamiento.validarEnlace(entrada.url);
    return this.prisma.$transaction(async (tx) => {
      const papel = await tx.papelTrabajo.create({
        data: {
          informeId,
          nombre: entrada.nombre,
          tipo: 'sharepoint',
          url: entrada.url,
          subidoPor: actor.usuarioId,
        },
      });
      await this.auditar(tx, actor, 'papel_trabajo.subido', papel.id, undefined, {
        informe: informe.codigo,
        nombre: entrada.nombre,
        url: entrada.url,
      });
      return papel.id;
    });
  }

  /** Visto bueno de la Jefatura. Repetirlo no cambia nada. */
  async revisar(papelId: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { papel, informe } = await this.cargarPapel(tx, papelId);
      this.exigirInformeAbierto(informe.estado);
      if (papel.revisadoEn !== null) return;
      const duenoEsJefatura = await this.repositorio.esJefatura(informe.creadoPor, tx);
      if (!puedeRevisarsePapel(papel.subidoPor, actor.usuarioId, duenoEsJefatura)) {
        throw new ErrorProhibido(
          'VIOLACION_SEGREGACION',
          'Nadie da el visto bueno a su propio papel',
        );
      }
      const ahora = new Date();
      const { count } = await tx.papelTrabajo.updateMany({
        where: { id: papelId, revisadoEn: null, eliminadoEn: null },
        data: { revisadoPor: actor.usuarioId, revisadoEn: ahora },
      });
      if (count === 0) return;
      await this.auditar(tx, actor, 'papel_trabajo.revisado', papelId, undefined, {
        informe: informe.codigo,
        nombre: papel.nombre,
      });
    });
  }

  /** Quita un papel sin visto bueno. El archivo se conserva en el NAS (retención). */
  async quitar(papelId: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { papel, informe } = await this.cargarPapel(tx, papelId);
      this.exigirInformeAbierto(informe.estado);
      if (!puedeQuitarsePapel(papel.revisadoEn !== null)) {
        throw new ErrorDeNegocio(
          'PAPEL_YA_REVISADO',
          'Un papel con visto bueno no se puede quitar',
        );
      }
      if (informe.creadoPor !== actor.usuarioId && actor.rolBase !== 'jefatura_auditoria') {
        throw new ErrorProhibido(
          'PROHIBIDO',
          'Solo el dueño del informe o la Jefatura pueden quitarlo',
        );
      }
      const { count } = await tx.papelTrabajo.updateMany({
        where: { id: papelId, revisadoEn: null, eliminadoEn: null },
        data: { eliminadoEn: new Date() },
      });
      if (count === 0) {
        throw new ErrorDeNegocio(
          'PAPEL_YA_REVISADO',
          'Un papel con visto bueno no se puede quitar',
        );
      }
      await this.auditar(
        tx,
        actor,
        'papel_trabajo.quitado',
        papelId,
        { nombre: papel.nombre },
        {
          informe: informe.codigo,
        },
      );
    });
  }

  // ───── Apoyo ─────

  /** Informe que admite papeles: no emitido, y el actor es su dueño o la Jefatura. */
  private async informeAbierto(informeId: string, actor: Actor) {
    const informe = await this.prisma.informeAuditoria.findFirst({
      where: { id: informeId, eliminadoEn: null },
    });
    if (!informe) throw new ErrorNoEncontrado('El informe no existe');
    this.exigirInformeAbierto(informe.estado);
    if (informe.creadoPor !== actor.usuarioId && actor.rolBase !== 'jefatura_auditoria') {
      throw new ErrorProhibido(
        'PROHIBIDO',
        'Solo el dueño del informe o la Jefatura pueden cargar papeles',
      );
    }
    return informe;
  }

  private exigirInformeAbierto(estado: string): void {
    if (estado === 'emitido') {
      throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'El informe ya fue emitido', {
        estadoActual: estado,
      });
    }
  }

  private async cargarPapel(
    tx: ClienteBaseDatos,
    papelId: string,
  ): Promise<{
    papel: PapelTrabajo;
    informe: { codigo: string; estado: string; creadoPor: string | null };
  }> {
    const papel = await tx.papelTrabajo.findFirst({ where: { id: papelId, eliminadoEn: null } });
    if (!papel) throw new ErrorNoEncontrado('El papel de trabajo no existe');
    const informe = await tx.informeAuditoria.findFirst({
      where: { id: papel.informeId, eliminadoEn: null },
      select: { codigo: true, estado: true, creadoPor: true },
    });
    if (!informe) throw new ErrorNoEncontrado('El informe no existe');
    return { papel, informe };
  }

  private auditar(
    cliente: ClienteBaseDatos,
    actor: Actor,
    accion: string,
    papelId: string,
    antes: unknown,
    despues: unknown,
  ): Promise<void> {
    return this.bitacora.registrar(
      { accion, entidad: 'papeles_trabajo', entidadId: papelId, antes, despues, actor },
      cliente,
    );
  }
}
