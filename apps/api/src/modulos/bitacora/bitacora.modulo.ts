import { Global, Module } from '@nestjs/common';
import { BitacoraConsultaServicio } from './bitacora-consulta.servicio.js';
import { BitacoraControlador } from './bitacora.controlador.js';
import { BitacoraServicio } from './bitacora.servicio.js';

@Global()
@Module({
  controllers: [BitacoraControlador],
  providers: [BitacoraServicio, BitacoraConsultaServicio],
  exports: [BitacoraServicio],
})
export class BitacoraModulo {}
