import { Controller, Get } from '@nestjs/common';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { SoloAutenticado } from '../../comun/permisos.js';
import { BandejaServicio } from './bandeja.servicio.js';

/**
 * `GET /api/v1/bandeja` (05 §4.3): los pendientes de quien consulta. Lo piden todos los roles, también el área
 * auditada (que no tiene `tablero.ver`); el servicio decide qué le corresponde a cada uno.
 */
@Controller('bandeja')
export class BandejaControlador {
  constructor(private readonly bandeja: BandejaServicio) {}

  @SoloAutenticado()
  @Get()
  consultar(@ActorActual() actor: Actor) {
    return this.bandeja.consultar(actor);
  }
}
