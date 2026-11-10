import { Module } from '@nestjs/common';
import { PlanesControlador } from './planes.controlador.js';
import { PlanesRepositorio } from './planes.repositorio.js';

@Module({
  controllers: [PlanesControlador],
  providers: [PlanesRepositorio],
  exports: [PlanesRepositorio],
})
export class PlanesModulo {}
