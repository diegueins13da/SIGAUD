import { Controller, Get } from '@nestjs/common';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { SoloAutenticado } from '../../comun/permisos.js';
import { BandejaServicio } from './bandeja.servicio.js';
import { ResumenPersonalServicio } from './resumen-personal.servicio.js';

/**
 * `GET /api/v1/bandeja` (05 §4.3): los pendientes de quien consulta. Lo piden todos los roles, también el área
 * auditada (que no tiene `tablero.ver`); el servicio decide qué le corresponde a cada uno.
 */
@Controller('bandeja')
export class BandejaControlador {
  constructor(
    private readonly bandeja: BandejaServicio,
    private readonly resumen: ResumenPersonalServicio,
  ) {}

  @SoloAutenticado()
  @Get()
  consultar(@ActorActual() actor: Actor) {
    return this.bandeja.consultar(actor);
  }

  /** `GET /api/v1/bandeja/resumen`: el estado de lo propio (hallazgos del auditor, compromisos del área). */
  @SoloAutenticado()
  @Get('resumen')
  async resumenPersonal(@ActorActual() actor: Actor) {
    return { datos: await this.resumen.consultar(actor) };
  }
}
