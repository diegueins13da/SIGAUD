import { Injectable } from '@nestjs/common';
import type { Archivo } from '@prisma/client';
import type { Readable } from 'node:stream';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { HallazgosRepositorio } from '../hallazgos/hallazgos.repositorio.js';
import { veLosPapeles } from '../informes/informes.presentacion.js';
import { InformesRepositorio } from '../informes/informes.repositorio.js';
import { AlmacenamientoServicio } from './almacenamiento.servicio.js';

export interface DescargaArchivo {
  readonly archivo: Archivo;
  readonly flujo: Readable;
}

/** Lo que se entrega al abrir una evidencia: el archivo, o la dirección del enlace de SharePoint. */
export type AperturaEvidencia =
  | { readonly tipo: 'archivo'; readonly descarga: DescargaArchivo }
  | { readonly tipo: 'enlace'; readonly url: string };

/**
 * Descarga de archivos (03 §7, RF-46): siempre pasa por la API, que aplica el alcance de quien pide y deja
 * el rastro de la apertura. Un archivo solo se entrega si pertenece a algo que la persona puede ver; si no,
 * responde como si no existiera. Los papeles de trabajo son del equipo de auditoría; las evidencias las ve
 * quien puede ver el hallazgo, y cada apertura queda en `accesos_evidencia`.
 */
@Injectable()
export class ArchivosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly informes: InformesRepositorio,
    private readonly hallazgos: HallazgosRepositorio,
    private readonly almacenamiento: AlmacenamientoServicio,
  ) {}

  async descargar(archivoId: string, actor: Actor): Promise<DescargaArchivo> {
    const papel = await this.prisma.papelTrabajo.findFirst({
      where: { archivoId, eliminadoEn: null },
      select: { id: true, informeId: true, nombre: true },
    });
    if (!papel) {
      // Si no es un papel, puede ser una evidencia: se entrega por el mismo camino que `abrirEvidencia`.
      const evidencia = await this.prisma.evidencia.findFirst({
        where: { archivoId, eliminadoEn: null },
        select: { id: true },
      });
      if (!evidencia) throw new ErrorNoEncontrado('El archivo no existe');
      const apertura = await this.abrirEvidencia(evidencia.id, actor);
      if (apertura.tipo !== 'archivo') throw new ErrorNoEncontrado('El archivo no existe');
      return apertura.descarga;
    }
    // Un papel que la persona no puede ver no se reconoce (no se revela que existe).
    if (!veLosPapeles(actor)) throw new ErrorNoEncontrado('El archivo no existe');
    const informe = await this.informes.obtener(actor, papel.informeId);

    const descarga = await this.almacenamiento.abrir(archivoId);
    await this.bitacora.registrar({
      accion: 'papel_trabajo.descargado',
      entidad: 'papeles_trabajo',
      entidadId: papel.id,
      despues: { informe: informe.codigo, nombre: papel.nombre },
      actor,
    });
    return descarga;
  }

  /**
   * Abre una evidencia (RF-46): comprueba que la persona vea el hallazgo, deja el rastro en
   * `accesos_evidencia` y entrega el archivo o la dirección del enlace.
   */
  async abrirEvidencia(evidenciaId: string, actor: Actor): Promise<AperturaEvidencia> {
    const evidencia = await this.prisma.evidencia.findFirst({
      where: { id: evidenciaId, eliminadoEn: null },
      include: { entregable: { select: { hallazgoId: true } } },
    });
    if (!evidencia) throw new ErrorNoEncontrado('La evidencia no existe');
    // Sin alcance sobre el hallazgo, la evidencia responde como si no existiera.
    await this.hallazgos.obtener(actor, evidencia.entregable.hallazgoId);

    const descarga =
      evidencia.tipo === 'nas' && evidencia.archivoId
        ? await this.almacenamiento.abrir(evidencia.archivoId)
        : undefined;
    await this.prisma.accesoEvidencia.create({
      data: {
        evidenciaId,
        usuarioId: actor.usuarioId,
        ...(actor.ip !== undefined ? { ip: actor.ip } : {}),
      },
    });
    if (descarga) return { tipo: 'archivo', descarga };
    if (evidencia.url) return { tipo: 'enlace', url: evidencia.url };
    throw new ErrorNoEncontrado('La evidencia no tiene contenido');
  }
}
