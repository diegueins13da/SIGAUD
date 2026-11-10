import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  esquemaAplicarBaseDatos,
  esquemaConexionBaseDatos,
  esquemaCuentaInstalacion,
  esquemaFinalizarInstalacion,
  esquemaOpcionalInstalacion,
  esquemaOrganizacionInstalacion,
  type EntradaAplicarBaseDatos,
  type EntradaConexionBaseDatos,
  type EntradaCuentaInstalacion,
  type EntradaFinalizarInstalacion,
  type EntradaOpcionalInstalacion,
  type EntradaOrganizacionInstalacion,
  type EventoProgreso,
} from '@sigaud/shared';
import { Publico } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { EstadoInstalacion } from './estado-instalacion.js';
import { GuardiaTokenInstalacion, SinTokenInstalacion } from './guardia-token-instalacion.js';
import { InstaladorServicio } from './instalador.servicio.js';

/**
 * Rutas de `/instalacion` (05 §4.1), fuera de `/api/v1`. Son públicas para el sistema de permisos
 * porque aún no existen usuarios; la protección es el token de instalación de la guardia.
 */
@Publico()
@UseGuards(GuardiaTokenInstalacion)
@Controller('instalacion')
export class InstaladorControlador {
  constructor(
    private readonly instalador: InstaladorServicio,
    private readonly estado: EstadoInstalacion,
  ) {}

  @SinTokenInstalacion()
  @Get('estado')
  consultarEstado() {
    return { datos: this.instalador.consultarEstado() };
  }

  @Get('requisitos')
  consultarRequisitos() {
    return { datos: this.instalador.consultarRequisitos() };
  }

  @Post('base-datos/probar')
  @HttpCode(200)
  async probarBaseDatos(
    @Body(new TuberiaZod(esquemaConexionBaseDatos)) entrada: EntradaConexionBaseDatos,
  ) {
    return { datos: await this.instalador.probarBaseDatos(entrada) };
  }

  @Post('base-datos/aplicar')
  @HttpCode(202)
  aplicarBaseDatos(
    @Body(new TuberiaZod(esquemaAplicarBaseDatos)) entrada: EntradaAplicarBaseDatos,
  ) {
    this.instalador.iniciarPreparacionBaseDatos(entrada);
    return { datos: { iniciado: true } };
  }

  /** Avance de la preparación de la base de datos por eventos enviados por el servidor (SSE). */
  @Get('progreso')
  transmitirProgreso(@Req() solicitud: FastifyRequest, @Res() respuesta: FastifyReply): void {
    respuesta.hijack();
    const flujo = respuesta.raw;
    flujo.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    });
    const enviar = (evento: EventoProgreso): void => {
      flujo.write(`data: ${JSON.stringify(evento)}\n\n`);
      if (evento.terminado) flujo.end();
    };
    if (this.estado.ultimoProgreso) enviar(this.estado.ultimoProgreso);
    if (flujo.writableEnded) return;
    const cancelar = this.estado.suscribirProgreso(enviar);
    solicitud.raw.on('close', cancelar);
  }

  @Post('organizacion')
  @HttpCode(200)
  async guardarOrganizacion(
    @Body(new TuberiaZod(esquemaOrganizacionInstalacion)) entrada: EntradaOrganizacionInstalacion,
    @Req() solicitud: FastifyRequest,
  ) {
    await this.instalador.guardarOrganizacion(entrada, solicitud.ip);
    return { datos: { guardado: true } };
  }

  @Post('administrador')
  @HttpCode(200)
  async crearAdministrador(
    @Body(new TuberiaZod(esquemaCuentaInstalacion)) entrada: EntradaCuentaInstalacion,
    @Req() solicitud: FastifyRequest,
  ) {
    await this.instalador.crearAdministrador(entrada, solicitud.ip);
    return { datos: { guardado: true } };
  }

  @Post('jefatura')
  @HttpCode(200)
  async crearJefatura(
    @Body(new TuberiaZod(esquemaCuentaInstalacion)) entrada: EntradaCuentaInstalacion,
    @Req() solicitud: FastifyRequest,
  ) {
    await this.instalador.crearJefatura(entrada, solicitud.ip);
    return { datos: { guardado: true } };
  }

  @Post('opcional')
  @HttpCode(200)
  async probarOpcional(
    @Body(new TuberiaZod(esquemaOpcionalInstalacion)) entrada: EntradaOpcionalInstalacion,
  ) {
    return { datos: await this.instalador.probarOpcional(entrada) };
  }

  @Post('finalizar')
  @HttpCode(200)
  async finalizar(
    @Body(new TuberiaZod(esquemaFinalizarInstalacion)) entrada: EntradaFinalizarInstalacion,
    @Req() solicitud: FastifyRequest,
  ) {
    await this.instalador.finalizar(entrada, solicitud.ip);
    return { datos: { reiniciando: true, urlPublica: entrada.urlPublica } };
  }
}
