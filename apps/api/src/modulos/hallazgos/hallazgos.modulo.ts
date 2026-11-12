import { Module } from '@nestjs/common';
import { HallazgosControlador } from './hallazgos.controlador.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { HallazgosServicio } from './hallazgos.servicio.js';

@Module({
  controllers: [HallazgosControlador],
  providers: [HallazgosRepositorio, HallazgosServicio],
  exports: [HallazgosRepositorio],
})
export class HallazgosModulo {}
