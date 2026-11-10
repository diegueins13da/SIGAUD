import { Global, Module } from '@nestjs/common';
import { SaludControlador } from './salud.controlador.js';
import { SaludServicio } from './salud.servicio.js';

@Global()
@Module({
  controllers: [SaludControlador],
  providers: [SaludServicio],
  exports: [SaludServicio],
})
export class SaludModulo {}
