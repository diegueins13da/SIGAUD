import { Module } from '@nestjs/common';
import { PlanesModulo } from '../planes/planes.modulo.js';
import { ReportesModulo } from '../reportes/reportes.modulo.js';
import { RevisionAccesosServicio } from './revision-accesos.servicio.js';
import { RevisionesAccesoControlador, TrimestralControlador } from './trimestral.controlador.js';
import { TrimestralServicio } from './trimestral.servicio.js';

/** Informe trimestral al órgano aprobador y revisión trimestral de accesos (T-606, T-607). */
@Module({
  imports: [PlanesModulo, ReportesModulo],
  controllers: [TrimestralControlador, RevisionesAccesoControlador],
  providers: [TrimestralServicio, RevisionAccesosServicio],
})
export class TrimestralModulo {}
