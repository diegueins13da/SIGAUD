import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import {
  esquemaIdentificador,
  esquemaResponderEncuesta,
  type EntradaResponderEncuesta,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { EncuestasServicio } from './encuestas.servicio.js';

/** `POST /api/v1/encuestas/:id/responder` (05 §4.5). */
@Controller('encuestas')
export class EncuestasControlador {
  constructor(private readonly encuestas: EncuestasServicio) {}

  @RequierePermiso('encuesta.responder')
  @HttpCode(204)
  @Post(':id/responder')
  async responder(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
    @Body(new TuberiaZod(esquemaResponderEncuesta)) entrada: EntradaResponderEncuesta,
  ): Promise<void> {
    await this.encuestas.responder(id, entrada, actor);
  }
}
