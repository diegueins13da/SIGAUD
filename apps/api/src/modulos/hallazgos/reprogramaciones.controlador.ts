import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import {
  esquemaDecisionReprogramacion,
  esquemaIdentificador,
  type EntradaDecisionReprogramacion,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { ReprogramacionServicio } from './reprogramacion.servicio.js';

/** `POST /api/v1/reprogramaciones/:id/aprobar|rechazar` (05 §4.6). El servicio valida que quien decide corresponda al nivel. */
@Controller('reprogramaciones')
export class ReprogramacionesControlador {
  constructor(private readonly reprogramaciones: ReprogramacionServicio) {}

  @RequierePermiso('reprogramacion.aprobar')
  @HttpCode(204)
  @Post(':id/aprobar')
  async aprobar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
    @Body(new TuberiaZod(esquemaDecisionReprogramacion)) entrada: EntradaDecisionReprogramacion,
  ): Promise<void> {
    await this.reprogramaciones.aprobar(id, entrada.nota, actor);
  }

  @RequierePermiso('reprogramacion.aprobar')
  @HttpCode(204)
  @Post(':id/rechazar')
  async rechazar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
    @Body(new TuberiaZod(esquemaDecisionReprogramacion)) entrada: EntradaDecisionReprogramacion,
  ): Promise<void> {
    await this.reprogramaciones.rechazar(id, entrada.nota, actor);
  }
}
