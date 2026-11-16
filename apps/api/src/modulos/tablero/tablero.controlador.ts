import { Controller, Get, Query } from '@nestjs/common';
import { esquemaConsultaTablero, type ConsultaTablero } from '@sigaud/shared';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { TableroServicio } from './tablero.servicio.js';

/** `GET /api/v1/tablero?origen=` (05 §4.8): las cifras del dashboard gerencial. */
@Controller('tablero')
export class TableroControlador {
  constructor(private readonly tablero: TableroServicio) {}

  @RequierePermiso('tablero.ver')
  @Get()
  async consultar(@Query(new TuberiaZod(esquemaConsultaTablero)) consulta: ConsultaTablero) {
    return { datos: await this.tablero.consultar(consulta) };
  }
}
