import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  esquemaConsultaInformes,
  esquemaIdentificador,
  type ConsultaInformes,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { InformesRepositorio } from './informes.repositorio.js';
import { presentarDetalleInforme, presentarResumenInforme } from './informes.presentacion.js';

/** Consulta de informes (05 §4.5). Registrar, revisar y emitir llegan con T-502 a T-505. */
@Controller('informes')
export class InformesControlador {
  constructor(private readonly informes: InformesRepositorio) {}

  @RequierePermiso('informe.ver')
  @Get()
  async listar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaInformes)) consulta: ConsultaInformes,
  ) {
    const { filas, total } = await this.informes.listar(actor, consulta);
    return {
      datos: filas.map(presentarResumenInforme),
      pagina: consulta.pagina,
      tamanoPagina: consulta.tamanoPagina,
      total,
    };
  }

  @RequierePermiso('informe.ver')
  @Get(':id')
  async obtener(
    @ActorActual() actor: Actor,
    @Param('id', new TuberiaZod(esquemaIdentificador)) id: string,
  ) {
    return { datos: presentarDetalleInforme(await this.informes.obtener(actor, id)) };
  }
}
