import { Controller, Get, Query } from '@nestjs/common';
import { esquemaConsultaTablero, type ConsultaTablero } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { TableroServicio } from './tablero.servicio.js';
import { PanelAreaServicio } from './panel-area.servicio.js';
import { VistaHallazgosServicio } from './vista-hallazgos.servicio.js';

/** `GET /api/v1/tablero?origen=` (05 §4.8): las cifras del dashboard gerencial. */
@Controller('tablero')
export class TableroControlador {
  constructor(
    private readonly tablero: TableroServicio,
    private readonly vistaHallazgos: VistaHallazgosServicio,
    private readonly panelArea: PanelAreaServicio,
  ) {}

  @RequierePermiso('tablero.ver')
  @Get()
  async consultar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaTablero)) consulta: ConsultaTablero,
  ) {
    return { datos: await this.tablero.consultar(consulta, actor) };
  }

  /** `GET /api/v1/tablero/mi-area` (05 §4.8): el panel del Auditado, solo con los hallazgos de sus cargos. */
  @RequierePermiso('tablero.ver_mi_area')
  @Get('mi-area')
  async miArea(@ActorActual() actor: Actor) {
    return { datos: await this.panelArea.consultar(actor) };
  }

  /** `GET /api/v1/tablero/hallazgos?origen=` (05 §4.8): tiempos, cumplimiento, reprogramaciones y concentración. */
  @RequierePermiso('tablero.ver')
  @Get('hallazgos')
  async hallazgos(@Query(new TuberiaZod(esquemaConsultaTablero)) consulta: ConsultaTablero) {
    return { datos: await this.vistaHallazgos.consultar(consulta) };
  }
}
