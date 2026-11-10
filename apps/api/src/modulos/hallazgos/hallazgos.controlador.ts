import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  esquemaConsultaHallazgos,
  esquemaIdentificador,
  type ConsultaHallazgos,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { presentarDetalleHallazgo, presentarResumenHallazgo } from './hallazgos.presentacion.js';

/** Consulta de hallazgos (05 §4.6). Las acciones sobre hallazgos llegan con T-506 a T-513. */
@Controller('hallazgos')
export class HallazgosControlador {
  constructor(private readonly hallazgos: HallazgosRepositorio) {}

  @RequierePermiso('hallazgo.ver')
  @Get()
  async listar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaHallazgos)) consulta: ConsultaHallazgos,
  ) {
    const { filas, total } = await this.hallazgos.listar(actor, consulta);
    return {
      datos: filas.map(presentarResumenHallazgo),
      pagina: consulta.pagina,
      tamanoPagina: consulta.tamanoPagina,
      total,
    };
  }

  @RequierePermiso('hallazgo.ver')
  @Get(':id')
  async obtener(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador)) id: string,
  ) {
    return { datos: presentarDetalleHallazgo(await this.hallazgos.obtener(actor, id)) };
  }
}
