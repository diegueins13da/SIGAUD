import { Module } from '@nestjs/common';
import { InformesControlador } from './informes.controlador.js';
import { InformesRepositorio } from './informes.repositorio.js';

@Module({
  controllers: [InformesControlador],
  providers: [InformesRepositorio],
  exports: [InformesRepositorio],
})
export class InformesModulo {}
