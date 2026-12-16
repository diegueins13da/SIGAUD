import { Controller, Delete, HttpCode, Param, Post } from '@nestjs/common';
import { esquemaIdentificador } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { PapelesTrabajoServicio } from './papeles-trabajo.servicio.js';

/** Visto bueno y retiro de un papel de trabajo (05 §4.5). */
@Controller('papeles-trabajo')
export class PapelesTrabajoControlador {
  constructor(private readonly papeles: PapelesTrabajoServicio) {}

  @RequierePermiso('papel_trabajo.revisar')
  @HttpCode(204)
  @Post(':id/revisar')
  async revisar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
  ): Promise<void> {
    await this.papeles.revisar(id, actor);
  }

  @RequierePermiso('papel_trabajo.quitar')
  @HttpCode(204)
  @Delete(':id')
  async quitar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
  ): Promise<void> {
    await this.papeles.quitar(id, actor);
  }
}
