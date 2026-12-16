import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { esquemaIdentificador } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { EvidenciasServicio } from './evidencias.servicio.js';

/** `DELETE /api/v1/evidencias/:id` (05 §4.6): quita una evidencia mientras el entregable no esté aprobado. */
@Controller('evidencias')
export class EvidenciasControlador {
  constructor(private readonly evidencias: EvidenciasServicio) {}

  @RequierePermiso('evidencia.subir')
  @HttpCode(204)
  @Delete(':id')
  async quitar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
  ): Promise<void> {
    await this.evidencias.quitar(id, actor);
  }
}
