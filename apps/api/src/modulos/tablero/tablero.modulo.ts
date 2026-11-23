import { Module } from '@nestjs/common';
import { PanelAreaServicio } from './panel-area.servicio.js';
import { VistaHallazgosServicio } from './vista-hallazgos.servicio.js';
import { InstantaneasServicio } from './instantaneas.servicio.js';
import { TableroControlador } from './tablero.controlador.js';
import { TableroServicio } from './tablero.servicio.js';

/** Dashboard gerencial (RF-80). */
@Module({
  controllers: [TableroControlador],
  providers: [TableroServicio, InstantaneasServicio, VistaHallazgosServicio, PanelAreaServicio],
  exports: [InstantaneasServicio],
})
export class TableroModulo {}
