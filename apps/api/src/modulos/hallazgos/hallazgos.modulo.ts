import { Module } from '@nestjs/common';
import { HallazgosControlador } from './hallazgos.controlador.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';

@Module({
  controllers: [HallazgosControlador],
  providers: [HallazgosRepositorio],
  exports: [HallazgosRepositorio],
})
export class HallazgosModulo {}
