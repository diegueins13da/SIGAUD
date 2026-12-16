import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  esquemaConfiguracionRespaldos,
  esquemaIdentificador,
  type EntradaConfiguracionRespaldos,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso, RequiereReautenticacion } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { RespaldosServicio } from './respaldos.servicio.js';

/** Respaldos de la base de datos (RNF-04, 10 §6): solo el Administrador los configura y los pide. */
@Controller('administracion')
export class RespaldosControlador {
  constructor(private readonly respaldos: RespaldosServicio) {}

  @RequierePermiso('sistema.administrar')
  @Get('configuracion/respaldos')
  async obtenerConfiguracion() {
    return { datos: await this.respaldos.obtenerConfiguracion() };
  }

  @RequierePermiso('sistema.administrar')
  @RequiereReautenticacion()
  @Put('configuracion/respaldos')
  @HttpCode(204)
  async guardarConfiguracion(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaConfiguracionRespaldos)) entrada: EntradaConfiguracionRespaldos,
  ): Promise<void> {
    await this.respaldos.guardarConfiguracion(entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Get('respaldos')
  async listar() {
    return { datos: await this.respaldos.listar() };
  }

  /** Hace un respaldo ahora y responde cuando termina (puede tardar según el tamaño de la base). */
  @RequierePermiso('sistema.administrar')
  @Post('respaldos')
  async crear(@ActorActual() actor: Actor) {
    return { datos: await this.respaldos.ejecutar('manual', actor) };
  }

  @RequierePermiso('sistema.administrar')
  @Post('respaldos/:id/verificar')
  @HttpCode(200)
  async verificar(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador, '(identificador)')) id: string,
  ) {
    return { datos: await this.respaldos.verificar(id, actor) };
  }
}
