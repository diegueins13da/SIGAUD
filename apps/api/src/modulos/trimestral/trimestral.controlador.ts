import { Body, Controller, Get, HttpCode, Param, Post, StreamableFile, Res } from '@nestjs/common';
import {
  esquemaCertificarRevisionAcceso,
  esquemaCrearTrimestral,
  esquemaPeriodoTrimestral,
  esquemaTomarConocimientoTrimestral,
  type EntradaCertificarRevisionAcceso,
  type EntradaTomarConocimientoTrimestral,
} from '@sigaud/shared';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { documentoAPdf } from '../reportes/documento.js';
import { RevisionAccesosServicio } from './revision-accesos.servicio.js';
import { trimestralADocumento } from './trimestral-documento.js';
import { TrimestralServicio } from './trimestral.servicio.js';

const periodo = () => new TuberiaZod(esquemaPeriodoTrimestral);

/** Informe trimestral al órgano aprobador (RF-82, F-11, 05 §4.8). */
@Controller('trimestral')
export class TrimestralControlador {
  constructor(private readonly trimestral: TrimestralServicio) {}

  @RequierePermiso('tablero.ver')
  @Get()
  async listar(@ActorActual() actor: Actor) {
    return { datos: await this.trimestral.listar(actor) };
  }

  @RequierePermiso('tablero.ver')
  @Get(':periodo')
  async obtener(@ActorActual() actor: Actor, @Param('periodo', periodo()) valor: string) {
    return { datos: await this.trimestral.obtener(actor, valor) };
  }

  /** Genera el borrador de un trimestre ya cerrado que todavía no tiene informe (el trabajo diario lo hace solo). */
  @RequierePermiso('trimestral.enviar')
  @Post()
  async generar(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCrearTrimestral)) entrada: z.infer<typeof esquemaCrearTrimestral>,
  ) {
    await this.trimestral.generar(entrada.periodo, actor);
    return { datos: { periodo: entrada.periodo } };
  }

  @RequierePermiso('trimestral.enviar')
  @Post(':periodo/recalcular')
  @HttpCode(204)
  async recalcular(
    @ActorActual() actor: Actor,
    @Param('periodo', periodo()) valor: string,
  ): Promise<void> {
    await this.trimestral.regenerar(actor, valor);
  }

  @RequierePermiso('trimestral.enviar')
  @Post(':periodo/enviar')
  @HttpCode(204)
  async enviar(
    @ActorActual() actor: Actor,
    @Param('periodo', periodo()) valor: string,
  ): Promise<void> {
    await this.trimestral.enviar(actor, valor);
  }

  @RequierePermiso('trimestral.tomar_conocimiento')
  @Post(':periodo/tomar-conocimiento')
  @HttpCode(204)
  async tomarConocimiento(
    @ActorActual() actor: Actor,
    @Param('periodo', periodo()) valor: string,
    @Body(new TuberiaZod(esquemaTomarConocimientoTrimestral))
    entrada: EntradaTomarConocimientoTrimestral,
  ): Promise<void> {
    await this.trimestral.tomarConocimiento(actor, valor, entrada.acta);
  }

  @RequierePermiso('tablero.ver')
  @Get(':periodo/pdf')
  async pdf(
    @ActorActual() actor: Actor,
    @Param('periodo', periodo()) valor: string,
    @Res({ passthrough: true }) respuesta: FastifyReply,
  ) {
    const informe = await this.trimestral.obtener(actor, valor);
    const contenido = await documentoAPdf(
      trimestralADocumento(informe.instantanea, {
        estado: informe.estado,
        actaOrgano: informe.actaOrgano,
        generadoPor: actor.nombreCompleto,
      }),
    );
    void respuesta.header(
      'Content-Disposition',
      `attachment; filename="Informe-trimestral-${valor}.pdf"`,
    );
    return new StreamableFile(contenido, { type: 'application/pdf' });
  }
}

/** Revisión trimestral de accesos (RF-101, F-12): la certifica la Jefatura de Auditoría. */
@Controller('revisiones-acceso')
export class RevisionesAccesoControlador {
  constructor(private readonly revisiones: RevisionAccesosServicio) {}

  @RequierePermiso('revision_acceso.certificar')
  @Get('pendiente')
  async pendiente() {
    return { datos: await this.revisiones.pendiente() };
  }

  @RequierePermiso('revision_acceso.certificar')
  @Get()
  async listar() {
    return { datos: await this.revisiones.listar() };
  }

  @RequierePermiso('revision_acceso.certificar')
  @Post()
  async certificar(
    @ActorActual() actor: Actor,
    @Body(new TuberiaZod(esquemaCertificarRevisionAcceso)) entrada: EntradaCertificarRevisionAcceso,
  ) {
    return { datos: { id: await this.revisiones.certificar(actor, entrada) } };
  }
}
