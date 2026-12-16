import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  esquemaConsultaNotificaciones,
  esquemaIdentificador,
  type ConsultaNotificaciones,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { SoloAutenticado } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { NotificacionesAppServicio } from './notificaciones-app.servicio.js';

/**
 * La campana (05 §4.3). Cada persona solo ve y marca las suyas, por eso las rutas piden únicamente una sesión:
 * el servicio filtra siempre por la persona que consulta.
 */
@Controller('notificaciones')
export class NotificacionesAppControlador {
  constructor(private readonly notificaciones: NotificacionesAppServicio) {}

  @SoloAutenticado()
  @Get()
  listar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaNotificaciones)) consulta: ConsultaNotificaciones,
  ) {
    return this.notificaciones.listar(actor, consulta);
  }

  @SoloAutenticado()
  @HttpCode(204)
  @Post('leer-todas')
  async leerTodas(@ActorActual() actor: Actor): Promise<void> {
    await this.notificaciones.marcarTodasLeidas(actor);
  }

  @SoloAutenticado()
  @HttpCode(204)
  @Post(':id/leer')
  async leer(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
  ): Promise<void> {
    await this.notificaciones.marcarLeida(id, actor);
  }
}
