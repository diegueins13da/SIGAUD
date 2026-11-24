import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  esquemaActualizarCargo,
  esquemaCambioDeTitular,
  esquemaCrearCargo,
  esquemaEliminarCargo,
  esquemaIdentificador,
  esquemaSuplencia,
  type EntradaActualizarCargo,
  type EntradaCambioDeTitular,
  type EntradaCrearCargo,
  type EntradaEliminarCargo,
  type EntradaSuplencia,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { Publico, RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { CargosServicio } from './cargos.servicio.js';

const identificador = () => new TuberiaZod(esquemaIdentificador);

/** Administración de cargos, titulares y suplencias (05 §4.7, RF-60 a RF-63). */
@Controller('administracion/cargos')
export class CargosAdminControlador {
  constructor(private readonly cargos: CargosServicio) {}

  @RequierePermiso('sistema.administrar')
  @Get()
  async listar() {
    return { datos: await this.cargos.listar() };
  }

  /** Catálogo de áreas habituales; va antes de las rutas con `:id`. */
  @RequierePermiso('sistema.administrar')
  @Get('areas-sugeridas')
  async areasSugeridas() {
    return { datos: await this.cargos.areasSugeridas() };
  }

  @RequierePermiso('sistema.administrar')
  @Post()
  async crear(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCrearCargo)) entrada: EntradaCrearCargo,
  ) {
    return { datos: { id: await this.cargos.crear(entrada, actor) } };
  }

  @RequierePermiso('sistema.administrar')
  @Patch(':id')
  @HttpCode(204)
  async actualizar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarCargo)) entrada: EntradaActualizarCargo,
  ): Promise<void> {
    await this.cargos.actualizar(id, entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Delete(':id')
  @HttpCode(204)
  async eliminar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaEliminarCargo)) entrada: EntradaEliminarCargo,
  ): Promise<void> {
    await this.cargos.eliminar(id, entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post(':id/cambio-titular/previsualizar')
  @HttpCode(200)
  async previsualizar(
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaCambioDeTitular)) entrada: EntradaCambioDeTitular,
  ) {
    return { datos: await this.cargos.previsualizarTraspaso(id, entrada) };
  }

  @RequierePermiso('sistema.administrar')
  @Post(':id/cambio-titular')
  @HttpCode(204)
  async cambiarTitular(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaCambioDeTitular)) entrada: EntradaCambioDeTitular,
  ): Promise<void> {
    await this.cargos.cambiarTitular(id, entrada, actor);
  }

  @RequierePermiso('sistema.administrar')
  @Post(':id/suplencias')
  async agregarSuplencia(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaSuplencia)) entrada: EntradaSuplencia,
  ) {
    return { datos: { id: await this.cargos.agregarSuplencia(id, entrada, actor) } };
  }
}

/** Terminar una suplencia: cuelga de `/administracion/suplencias`, no de un cargo. */
@Controller('administracion/suplencias')
export class SuplenciasControlador {
  constructor(private readonly cargos: CargosServicio) {}

  @RequierePermiso('sistema.administrar')
  @Delete(':id')
  @HttpCode(204)
  async terminar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.cargos.terminarSuplencia(id, actor);
  }
}

/**
 * Enlace que recibe el nuevo titular por correo (05 §4.7): público, de un solo uso y con 15 días de vigencia. No hay
 * sesión: el enlace mismo es la prueba, y uno inexistente o vencido responde siempre `404`.
 */
@Controller('traspaso')
export class TraspasoControlador {
  constructor(private readonly cargos: CargosServicio) {}

  @Publico()
  @Get(':token')
  async ver(@Param('token') token: string) {
    return { datos: await this.cargos.verTraspaso(token) };
  }

  @Publico()
  @Post(':token/confirmar')
  @HttpCode(204)
  async confirmar(@Param('token') token: string): Promise<void> {
    await this.cargos.confirmarTraspaso(token);
  }
}
