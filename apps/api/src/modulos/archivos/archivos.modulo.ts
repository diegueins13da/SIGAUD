import { Global, Module } from '@nestjs/common';
import { HallazgosModulo } from '../hallazgos/hallazgos.modulo.js';
import { InformesModulo } from '../informes/informes.modulo.js';
import { AlmacenamientoServicio } from './almacenamiento.servicio.js';
import { AperturaEvidenciasControlador, ArchivosControlador } from './archivos.controlador.js';
import { ArchivosServicio } from './archivos.servicio.js';
import { ComprobacionNasServicio } from './comprobacion-nas.servicio.js';
import { IntegridadArchivosServicio } from './integridad.servicio.js';

/** Archivos de la cooperativa en el NAS: almacenamiento en *streaming* y descarga con control de alcance. */
@Global()
@Module({
  imports: [InformesModulo, HallazgosModulo],
  controllers: [ArchivosControlador, AperturaEvidenciasControlador],
  providers: [
    AlmacenamientoServicio,
    ArchivosServicio,
    ComprobacionNasServicio,
    IntegridadArchivosServicio,
  ],
  exports: [AlmacenamientoServicio],
})
export class ArchivosModulo {}
