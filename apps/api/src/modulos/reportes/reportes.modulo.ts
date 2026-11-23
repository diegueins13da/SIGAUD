import { Module } from '@nestjs/common';
import { ReportesControlador } from './reportes.controlador.js';
import { ReportesGestionServicio } from './reportes-gestion.servicio.js';
import { ReportesServicio } from './reportes.servicio.js';

/** Reportes analíticos (RF-81). */
@Module({
  controllers: [ReportesControlador],
  providers: [ReportesServicio, ReportesGestionServicio],
  exports: [ReportesGestionServicio],
})
export class ReportesModulo {}
