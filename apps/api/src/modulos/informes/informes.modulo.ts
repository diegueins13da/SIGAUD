import { Module } from '@nestjs/common';
import { InformesControlador } from './informes.controlador.js';
import { InformesRepositorio } from './informes.repositorio.js';
import { InformesServicio } from './informes.servicio.js';
import { PapelesTrabajoControlador } from './papeles-trabajo.controlador.js';
import { PapelesTrabajoServicio } from './papeles-trabajo.servicio.js';

@Module({
  controllers: [InformesControlador, PapelesTrabajoControlador],
  providers: [InformesRepositorio, InformesServicio, PapelesTrabajoServicio],
  exports: [InformesRepositorio],
})
export class InformesModulo {}
