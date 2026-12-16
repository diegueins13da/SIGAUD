import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import {
  esquemaActualizarInforme,
  esquemaAgregarEnlacePapel,
  esquemaConsultaInformes,
  esquemaCrearInforme,
  esquemaDevolverInforme,
  esquemaEliminarInforme,
  esquemaIdentificador,
  esquemaReunionCierre,
  esquemaRevertirEmision,
  type ConsultaInformes,
  type EntradaActualizarInforme,
  type EntradaAgregarEnlacePapel,
  type EntradaCrearInforme,
  type EntradaDevolverInforme,
  type EntradaEliminarInforme,
  type EntradaReunionCierre,
  type EntradaRevertirEmision,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { ErrorDeValidacion } from '../../comun/errores.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { InformesRepositorio } from './informes.repositorio.js';
import {
  presentarDetalleInforme,
  presentarPapeles,
  presentarResumenInforme,
  veLosPapeles,
} from './informes.presentacion.js';
import { EncuestasServicio } from './encuestas.servicio.js';
import { InformesServicio } from './informes.servicio.js';
import { PapelesTrabajoServicio } from './papeles-trabajo.servicio.js';

const identificador = () => new TuberiaZod(esquemaIdentificador, '(identificador)');

/** Rutas de `/api/v1/informes` (05 §4.5): consulta, ciclo de vida del informe y sus papeles de trabajo. */
@Controller('informes')
export class InformesControlador {
  constructor(
    private readonly informes: InformesRepositorio,
    private readonly servicio: InformesServicio,
    private readonly papeles: PapelesTrabajoServicio,
    private readonly encuestas: EncuestasServicio,
  ) {}

  // ───── Consulta ─────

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
  async obtener(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    const contexto = await this.informes.obtenerConContexto(actor, id);
    const preparacion = await this.informes.preparacion(id);
    return {
      datos: presentarDetalleInforme(
        contexto,
        preparacion,
        await this.informes.resultadoEncuesta(id),
        actor,
      ),
    };
  }

  @RequierePermiso('informe.ver')
  @Get(':id/preparacion')
  async preparacion(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    await this.informes.obtener(actor, id);
    return { datos: await this.informes.preparacion(id) };
  }

  /** Las encuestas de las áreas de la persona (el auditado) en este informe. */
  @RequierePermiso('encuesta.responder')
  @Get(':id/encuesta')
  async encuesta(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    return { datos: await this.encuestas.delInforme(id, actor) };
  }

  // ───── Registro y edición ─────

  @RequierePermiso('informe.crear')
  @Post()
  async crear(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCrearInforme)) entrada: EntradaCrearInforme,
  ) {
    return { datos: await this.servicio.crear(entrada, actor) };
  }

  @RequierePermiso('informe.editar_borrador')
  @HttpCode(204)
  @Patch(':id')
  async actualizar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarInforme)) entrada: EntradaActualizarInforme,
  ): Promise<void> {
    await this.servicio.actualizar(id, entrada, actor);
  }

  @RequierePermiso('informe.eliminar_borrador')
  @HttpCode(204)
  @Delete(':id')
  async eliminar(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaEliminarInforme)) entrada: EntradaEliminarInforme,
  ): Promise<void> {
    await this.servicio.eliminar(id, entrada.motivo, actor);
  }

  // ───── Revisión y emisión ─────

  @RequierePermiso('informe.enviar_revision')
  @HttpCode(204)
  @Post(':id/enviar-revision')
  async enviarARevision(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    await this.servicio.enviarARevision(id, actor);
  }

  @RequierePermiso('informe.retirar')
  @HttpCode(204)
  @Post(':id/retirar')
  async retirar(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    await this.servicio.retirar(id, actor);
  }

  @RequierePermiso('informe.devolver')
  @HttpCode(204)
  @Post(':id/devolver')
  async devolver(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaDevolverInforme)) entrada: EntradaDevolverInforme,
  ) {
    await this.servicio.devolver(id, entrada.nota, actor);
  }

  @RequierePermiso('informe.emitir')
  @HttpCode(204)
  @Post(':id/emitir')
  async emitir(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    await this.servicio.emitir(id, actor);
  }

  @RequierePermiso('informe.revertir_emision')
  @HttpCode(204)
  @Post(':id/revertir-emision')
  async revertirEmision(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaRevertirEmision)) entrada: EntradaRevertirEmision,
  ) {
    await this.servicio.revertirEmision(id, entrada.motivo, actor);
  }

  @RequierePermiso('informe.dar_acuse')
  @HttpCode(204)
  @Post(':id/acuse')
  async darAcuse(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    await this.servicio.darAcuse(id, actor);
  }

  @RequierePermiso('informe.registrar_reunion_cierre')
  @HttpCode(204)
  @Put(':id/reunion-cierre')
  async registrarReunionCierre(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaReunionCierre)) entrada: EntradaReunionCierre,
  ) {
    await this.servicio.registrarReunionCierre(id, entrada, actor);
  }

  // ───── Papeles de trabajo ─────

  @RequierePermiso('informe.ver')
  @Get(':id/papeles-trabajo')
  async listarPapeles(@ActorActual() actor: Actor, @Param('id', identificador()) id: string) {
    const contexto = await this.informes.obtenerConContexto(actor, id);
    return { datos: veLosPapeles(actor) ? presentarPapeles(contexto) : [] };
  }

  /**
   * Sube uno o varios archivos (*multipart*, campo `archivo`) o registra un enlace de SharePoint
   * (`{nombre, url}` en JSON).
   */
  @RequierePermiso('papel_trabajo.subir')
  @Post(':id/papeles-trabajo')
  async agregarPapel(
    @ActorActual() actor: Actor,
    @Param('id', identificador()) id: string,
    @Req() peticion: FastifyRequest,
    @Body() cuerpo: unknown,
  ) {
    if (!peticion.isMultipart()) {
      const analizado = esquemaAgregarEnlacePapel.safeParse(cuerpo);
      if (!analizado.success) {
        throw new ErrorDeValidacion(
          Object.fromEntries(
            analizado.error.issues.map((p) => [String(p.path[0] ?? 'cuerpo'), 'INVALIDO']),
          ),
        );
      }
      const entrada: EntradaAgregarEnlacePapel = analizado.data;
      return { datos: { ids: [await this.papeles.agregarEnlace(id, entrada, actor)] } };
    }
    const ids: string[] = [];
    for await (const parte of peticion.parts()) {
      if (parte.type !== 'file') continue;
      try {
        ids.push(
          await this.papeles.subirArchivo(
            id,
            {
              flujo: parte.file,
              nombreOriginal: parte.filename,
              fueTruncado: () => parte.file.truncated,
            },
            actor,
          ),
        );
      } catch (error) {
        // Se vacía lo que falta del archivo para no dejar la subida colgada.
        parte.file.resume();
        throw error;
      }
    }
    if (ids.length === 0) throw new ErrorDeValidacion({ archivo: 'REQUERIDO' });
    return { datos: { ids } };
  }
}
