import { Injectable } from '@nestjs/common';
import type { Archivo } from '@prisma/client';
import type { Readable } from 'node:stream';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';
import { veLosPapeles } from '../informes/informes.presentacion.js';
import { InformesRepositorio } from '../informes/informes.repositorio.js';
import { AlmacenamientoServicio } from './almacenamiento.servicio.js';

export interface DescargaArchivo {
  readonly archivo: Archivo;
  readonly flujo: Readable;
}

/**
 * Descarga de archivos (03 §7, RF-46): siempre pasa por la API, que aplica el alcance de quien pide y deja
 * el rastro de la apertura. Un archivo solo se entrega si pertenece a algo que la persona puede ver; si no,
 * responde como si no existiera. Las evidencias de los hallazgos se enlazan con T-509.
 */
@Injectable()
export class ArchivosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly informes: InformesRepositorio,
    private readonly almacenamiento: AlmacenamientoServicio,
  ) {}

  async descargar(archivoId: string, actor: Actor): Promise<DescargaArchivo> {
    const papel = await this.prisma.papelTrabajo.findFirst({
      where: { archivoId, eliminadoEn: null },
      select: { id: true, informeId: true, nombre: true },
    });
    // Un archivo que no es un papel visible para esta persona no se reconoce (no se revela que existe).
    if (!papel || !veLosPapeles(actor)) throw new ErrorNoEncontrado('El archivo no existe');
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
}
