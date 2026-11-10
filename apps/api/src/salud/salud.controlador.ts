import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import type { RespuestaSalud } from '@sigaud/shared';
import { Publico } from '../comun/permisos.js';
import { SaludServicio } from './salud.servicio.js';

@Controller('salud')
export class SaludControlador {
  constructor(private readonly saludServicio: SaludServicio) {}

  /** Responde 200 si todo funciona y 503 si alguna comprobación falla (10 §8). No pide sesión. */
  @Publico()
  @Get()
  async consultar(@Res({ passthrough: true }) respuesta: FastifyReply): Promise<RespuestaSalud> {
    const resultado = await this.saludServicio.consultar();
    if (resultado.estado !== 'ok') void respuesta.status(HttpStatus.SERVICE_UNAVAILABLE);
    return resultado;
  }
}
