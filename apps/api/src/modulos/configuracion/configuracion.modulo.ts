import { Module } from '@nestjs/common';
import { ConfiguracionAuditoriaControlador } from './configuracion-auditoria.controlador.js';
import { ConfiguracionAuditoriaServicio } from './configuracion-auditoria.servicio.js';

/** Configuración de la cooperativa y de la auditoría (Hito 3, 05 §4.9). */
@Module({
  controllers: [ConfiguracionAuditoriaControlador],
  providers: [ConfiguracionAuditoriaServicio],
  exports: [ConfiguracionAuditoriaServicio],
})
export class ConfiguracionModulo {}
