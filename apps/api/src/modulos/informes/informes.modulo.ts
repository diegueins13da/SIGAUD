import { Module } from '@nestjs/common';
import { EncuestasControlador } from './encuestas.controlador.js';
import { EncuestasServicio } from './encuestas.servicio.js';
import { InformesControlador } from './informes.controlador.js';
import { InformesRepositorio } from './informes.repositorio.js';
import { InformesServicio } from './informes.servicio.js';
import { PapelesTrabajoControlador } from './papeles-trabajo.controlador.js';
import { PapelesTrabajoServicio } from './papeles-trabajo.servicio.js';

@Module({
  controllers: [InformesControlador, PapelesTrabajoControlador, EncuestasControlador],
  providers: [InformesRepositorio, InformesServicio, PapelesTrabajoServicio, EncuestasServicio],
  exports: [InformesRepositorio],
})
export class InformesModulo {}
