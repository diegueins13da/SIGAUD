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
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import {
  esquemaActualizarActividadNormativa,
  esquemaActualizarAprobacion,
  esquemaActualizarEscala,
  esquemaActualizarIndicador,
  esquemaActualizarIntegrante,
  esquemaActualizarNiveles,
  esquemaActualizarOrganizacion,
  esquemaActualizarRol,
  esquemaCrearActividadNormativa,
  esquemaCrearIndicador,
  esquemaCrearIntegrante,
  esquemaCrearRol,
  esquemaIdentificador,
  esquemaSubirLogo,
  type EntradaActualizarActividadNormativa,
  type EntradaActualizarAprobacion,
  type EntradaActualizarEscala,
  type EntradaActualizarIndicador,
  type EntradaActualizarIntegrante,
  type EntradaActualizarOrganizacion,
  type EntradaActualizarRol,
  type EntradaCrearActividadNormativa,
  type EntradaCrearIndicador,
  type EntradaCrearIntegrante,
  type EntradaCrearRol,
  type EntradaNivelRiesgo,
  type EntradaSubirLogo,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { RequierePermiso, SoloAutenticado } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { ConfiguracionAuditoriaServicio } from './configuracion-auditoria.servicio.js';

const identificador = () => new TuberiaZod(esquemaIdentificador, '(identificador)');

/** Rutas de `/api/v1/configuracion` (05 §4.9): solo la Jefatura de Auditoría modifica la configuración. */
@Controller('configuracion')
export class ConfiguracionAuditoriaControlador {
  constructor(private readonly configuracion: ConfiguracionAuditoriaServicio) {}

  @RequierePermiso('configuracion_auditoria.administrar')
  @Get('auditoria')
  async obtener() {
    return { datos: await this.configuracion.obtener() };
  }

  // ───── Cooperativa ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Patch('organizacion')
  @HttpCode(204)
  async actualizarOrganizacion(
    @Body(new TuberiaZod(esquemaActualizarOrganizacion)) entrada: EntradaActualizarOrganizacion,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarOrganizacion(entrada, actor);
  }

  /** El logo lo ve toda persona con sesión: aparece en la barra lateral y en los reportes. */
  @SoloAutenticado()
  @Get('organizacion/logo')
  async obtenerLogo(@Res({ passthrough: true }) respuesta: FastifyReply): Promise<StreamableFile> {
    const logo = await this.configuracion.obtenerLogo();
    // Aunque sea un SVG con contenido inesperado, abierto directamente no puede ejecutar scripts.
    void respuesta.header(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    void respuesta.header('Cache-Control', 'private, max-age=300');
    void respuesta.header('ETag', `"${logo.sha256}"`);
    return new StreamableFile(logo.contenido, { type: logo.tipoMime });
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Post('organizacion/logo')
  @HttpCode(204)
  async subirLogo(
    @Body(new TuberiaZod(esquemaSubirLogo)) entrada: EntradaSubirLogo,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.subirLogo(entrada, actor);
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Delete('organizacion/logo')
  @HttpCode(204)
  async quitarLogo(@ActorActual() actor: Actor): Promise<void> {
    await this.configuracion.quitarLogo(actor);
  }

  // ───── Equipo de auditoría ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Get('personas-directorio')
  async personasDelDirectorio() {
    return { datos: await this.configuracion.personasDelDirectorio() };
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Post('integrantes')
  async crearIntegrante(
    @Body(new TuberiaZod(esquemaCrearIntegrante)) entrada: EntradaCrearIntegrante,
    @ActorActual() actor: Actor,
  ) {
    return { datos: { id: await this.configuracion.crearIntegrante(entrada, actor) } };
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Patch('integrantes/:id')
  @HttpCode(204)
  async actualizarIntegrante(
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarIntegrante)) entrada: EntradaActualizarIntegrante,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarIntegrante(id, entrada, actor);
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Delete('integrantes/:id')
  @HttpCode(204)
  async eliminarIntegrante(
    @Param('id', identificador()) id: string,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.eliminarIntegrante(id, actor);
  }

  // ───── Metodología de riesgo ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Put('escala-riesgo')
  async actualizarEscala(
    @Body(new TuberiaZod(esquemaActualizarEscala)) entrada: EntradaActualizarEscala,
    @ActorActual() actor: Actor,
  ) {
    return { datos: await this.configuracion.actualizarEscala(entrada, actor) };
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Put('niveles-riesgo')
  @HttpCode(204)
  async actualizarNiveles(
    @Body(new TuberiaZod(esquemaActualizarNiveles)) niveles: EntradaNivelRiesgo[],
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarNiveles(niveles, actor);
  }

  // ───── Catálogo normativo ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Post('actividades-normativas')
  async crearActividadNormativa(
    @Body(new TuberiaZod(esquemaCrearActividadNormativa)) entrada: EntradaCrearActividadNormativa,
    @ActorActual() actor: Actor,
  ) {
    return { datos: { id: await this.configuracion.crearActividadNormativa(entrada, actor) } };
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Patch('actividades-normativas/:id')
  @HttpCode(204)
  async actualizarActividadNormativa(
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarActividadNormativa))
    entrada: EntradaActualizarActividadNormativa,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarActividadNormativa(id, entrada, actor);
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Delete('actividades-normativas/:id')
  @HttpCode(204)
  async eliminarActividadNormativa(
    @Param('id', identificador()) id: string,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.eliminarActividadNormativa(id, actor);
  }

  // ───── Indicadores ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Post('indicadores')
  async crearIndicador(
    @Body(new TuberiaZod(esquemaCrearIndicador)) entrada: EntradaCrearIndicador,
    @ActorActual() actor: Actor,
  ) {
    return { datos: { id: await this.configuracion.crearIndicador(entrada, actor) } };
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Patch('indicadores/:id')
  @HttpCode(204)
  async actualizarIndicador(
    @Param('id', identificador()) id: string,
    @Body(new TuberiaZod(esquemaActualizarIndicador)) entrada: EntradaActualizarIndicador,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarIndicador(id, entrada, actor);
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Delete('indicadores/:id')
  @HttpCode(204)
  async eliminarIndicador(
    @Param('id', identificador()) id: string,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.eliminarIndicador(id, actor);
  }

  // ───── Roles (RF-96) ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Post('roles')
  async crearRol(
    @Body(new TuberiaZod(esquemaCrearRol)) entrada: EntradaCrearRol,
    @ActorActual() actor: Actor,
  ) {
    return { datos: { clave: await this.configuracion.crearRol(entrada, actor) } };
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Patch('roles/:clave')
  @HttpCode(204)
  async actualizarRol(
    @Param('clave') clave: string,
    @Body(new TuberiaZod(esquemaActualizarRol)) entrada: EntradaActualizarRol,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarRol(clave, entrada, actor);
  }

  @RequierePermiso('configuracion_auditoria.administrar')
  @Delete('roles/:clave')
  @HttpCode(204)
  async eliminarRol(@Param('clave') clave: string, @ActorActual() actor: Actor): Promise<void> {
    await this.configuracion.eliminarRol(clave, actor);
  }

  // ───── Aprobación y plazos ─────

  @RequierePermiso('configuracion_auditoria.administrar')
  @Patch('aprobacion')
  @HttpCode(204)
  async actualizarAprobacion(
    @Body(new TuberiaZod(esquemaActualizarAprobacion)) entrada: EntradaActualizarAprobacion,
    @ActorActual() actor: Actor,
  ): Promise<void> {
    await this.configuracion.actualizarAprobacion(entrada, actor);
  }
}
