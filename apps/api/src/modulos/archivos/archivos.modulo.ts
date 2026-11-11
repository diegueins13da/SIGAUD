import { Global, Module } from '@nestjs/common';
import { InformesModulo } from '../informes/informes.modulo.js';
import { AlmacenamientoServicio } from './almacenamiento.servicio.js';
import { ArchivosControlador } from './archivos.controlador.js';
import { ArchivosServicio } from './archivos.servicio.js';

/** Archivos de la cooperativa en el NAS: almacenamiento en *streaming* y descarga con control de alcance. */
@Global()
@Module({
  imports: [InformesModulo],
  controllers: [ArchivosControlador],
  providers: [AlmacenamientoServicio, ArchivosServicio],
  exports: [AlmacenamientoServicio],
})
export class ArchivosModulo {}
