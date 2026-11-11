import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { esquemaIdentificador } from '@sigaud/shared';
import type { FastifyReply } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { SoloAutenticado } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { ArchivosServicio } from './archivos.servicio.js';

/** Codifica el nombre para `Content-Disposition` (RFC 5987) sin dejar pasar comillas ni saltos de línea. */
function disposicion(nombre: string): string {
  const alternativo = nombre.replaceAll(/[^\x20-\x7e]|["\\]/g, '_');
  return `attachment; filename="${alternativo}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

/** `GET /api/v1/archivos/:id` (05 §4.5): entrega el archivo con el control de alcance y el registro de acceso. */
@Controller('archivos')
export class ArchivosControlador {
  constructor(private readonly archivos: ArchivosServicio) {}

  // El alcance (qué archivos puede ver cada rol) lo decide el servicio según a qué pertenece el archivo.
  @SoloAutenticado()
  @Get(':id')
  async descargar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador)) id: string,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ): Promise<StreamableFile> {
    const { archivo, flujo } = await this.archivos.descargar(id, actor);
    void respuesta.header('Content-Disposition', disposicion(archivo.nombreOriginal));
    void respuesta.header('Content-Length', archivo.tamanoBytes.toString());
    void respuesta.header('Cache-Control', 'private, no-store');
    return new StreamableFile(flujo, { type: archivo.tipoMime });
  }
}
