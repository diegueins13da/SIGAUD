import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  esquemaActualizarHallazgo,
  esquemaConsultaHallazgos,
  esquemaCrearHallazgo,
  esquemaEliminarHallazgo,
  esquemaIdentificador,
  esquemaNotaHallazgo,
  esquemaResponderHallazgo,
  type ConsultaHallazgos,
  type EntradaNotaHallazgo,
  type EntradaResponderHallazgo,
  type EntradaActualizarHallazgo,
  type EntradaCrearHallazgo,
  type EntradaEliminarHallazgo,
} from '@sigaud/shared';
import type { FastifyReply } from 'fastify';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { tablaACsv } from '../../comun/csv.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import {
  ENCABEZADO_EXPORTACION,
  filaDeExportacion,
  presentarDetalleHallazgo,
  presentarResumenHallazgo,
} from './hallazgos.presentacion.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { HallazgosServicio } from './hallazgos.servicio.js';
import { RespuestaHallazgoServicio } from './respuesta-hallazgo.servicio.js';

const identificador = () => new TuberiaZod(esquemaIdentificador);

/** Rutas de `/api/v1/hallazgos` (05 §4.6). La respuesta, el plan, las evidencias y el cierre llegan con T-507 a T-512. */
@Controller('hallazgos')
export class HallazgosControlador {
  constructor(
    private readonly hallazgos: HallazgosRepositorio,
    private readonly servicio: HallazgosServicio,
    private readonly respuestas: RespuestaHallazgoServicio,
  ) {}

  /** Lista paginada; con `?formato=csv` descarga todo lo filtrado, listo para Excel. */
  @RequierePermiso('hallazgo.ver')
  @Get()
  async listar(
    @ActorActual() actor: Actor,
    @Query(new TuberiaZod(esquemaConsultaHallazgos)) consulta: ConsultaHallazgos,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const contexto = await this.hallazgos.contextoAlertas(actor);
    if (consulta.formato === 'csv') {
      const filas = await this.hallazgos.listarTodos(actor, consulta, contexto);
      void respuesta.header('Content-Disposition', 'attachment; filename="hallazgos.csv"');
      return new StreamableFile(
        Buffer.from(
          tablaACsv(
            ENCABEZADO_EXPORTACION,
            filas.map((fila) => filaDeExportacion(fila, contexto)),
          ),
          'utf-8',
        ),
        { type: 'text/csv; charset=utf-8' },
      );
    }
    const { filas, total } = await this.hallazgos.listar(actor, consulta, contexto);
    return {
      datos: filas.map((fila) => presentarResumenHallazgo(fila, actor, contexto)),
      pagina: consulta.pagina,
      tamanoPagina: consulta.tamanoPagina,
      total,
    };
  }

  @RequierePermiso('hallazgo.ver')
  @Get(':id')
  async obtener(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    const contexto = await this.hallazgos.contextoAlertas(actor);
    return {
      datos: presentarDetalleHallazgo(await this.hallazgos.obtener(actor, id), actor, contexto),
    };
  }

  @RequierePermiso('hallazgo.crear')
  @Post()
  async crear(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCrearHallazgo)) entrada: EntradaCrearHallazgo,
  ) {
    return { datos: await this.servicio.crear(entrada, actor) };
  }

  @RequierePermiso('hallazgo.editar')
  @HttpCode(204)
  @Patch(':id')
  async actualizar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarHallazgo)) entrada: EntradaActualizarHallazgo,
  ): Promise<void> {
    await this.servicio.actualizar(id, entrada, actor);
  }

  @RequierePermiso('hallazgo.eliminar')
  @HttpCode(204)
  @Delete(':id')
  async eliminar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaEliminarHallazgo)) entrada: EntradaEliminarHallazgo,
  ): Promise<void> {
    await this.servicio.eliminar(id, entrada.motivo, actor);
  }

  // ───── Respuesta de la administración (F-05) ─────

  /** El área acepta con un plan, discrepa o propone asumir el riesgo. La respuesta dice si exige la Jefatura. */
  @RequierePermiso('hallazgo.responder')
  @HttpCode(200)
  @Post(':id/respuesta')
  async responder(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaResponderHallazgo)) entrada: EntradaResponderHallazgo,
  ) {
    return { datos: await this.respuestas.responder(id, entrada, actor) };
  }

  /** El servicio decide el nivel: el auditor dueño y, si la fecha excede el plazo, después la Jefatura. */
  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/plan-accion/aprobar')
  async aprobarPlan(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.respuestas.aprobarPlan(id, actor);
  }

  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/plan-accion/devolver')
  async devolverPlan(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaNotaHallazgo)) entrada: EntradaNotaHallazgo,
  ): Promise<void> {
    await this.respuestas.devolverPlan(id, entrada.nota, actor);
  }

  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/discrepancia/mantener')
  async mantenerHallazgo(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaNotaHallazgo)) entrada: EntradaNotaHallazgo,
  ): Promise<void> {
    await this.respuestas.mantenerHallazgo(id, entrada.nota, actor);
  }

  @RequierePermiso('plan_accion.aprobar')
  @HttpCode(204)
  @Post(':id/discrepancia/aceptar')
  async aceptarDescargo(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
  ): Promise<void> {
    await this.respuestas.aceptarDescargo(id, actor);
  }
}
