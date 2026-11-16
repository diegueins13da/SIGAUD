import { Module } from '@nestjs/common';
import { VistaHallazgosServicio } from './vista-hallazgos.servicio.js';
import { InstantaneasServicio } from './instantaneas.servicio.js';
import { TableroControlador } from './tablero.controlador.js';
import { TableroServicio } from './tablero.servicio.js';

/** Dashboard gerencial (RF-80). */
@Module({
  controllers: [TableroControlador],
  providers: [TableroServicio, InstantaneasServicio, VistaHallazgosServicio],
  exports: [InstantaneasServicio],
})
export class TableroModulo {}
