import { Controller, Get } from '@nestjs/common';
import { RequierePermiso } from '../../comun/permisos.js';
import { EjecucionServicio } from './ejecucion.servicio.js';

/**
 * Lectura mínima de las áreas (cargos) para elegir a quién se notifica el inicio de un trabajo (F-02).
 * La administración completa de cargos, titulares y suplencias llega con T-307.
 */
@Controller('cargos')
export class CargosControlador {
  constructor(private readonly ejecucion: EjecucionServicio) {}

  @RequierePermiso('actividad.iniciar')
  @Get()
  async listar() {
    return { datos: await this.ejecucion.cargosNotificables() };
  }
}
