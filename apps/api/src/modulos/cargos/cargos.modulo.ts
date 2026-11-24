import { Module } from '@nestjs/common';
import {
  CargosAdminControlador,
  SuplenciasControlador,
  TraspasoControlador,
} from './cargos.controlador.js';
import { CargosServicio } from './cargos.servicio.js';

@Module({
  controllers: [CargosAdminControlador, SuplenciasControlador, TraspasoControlador],
  providers: [CargosServicio],
  // La baja de una persona (Administración) traspasa sus áreas con este mismo servicio, en una sola transacción.
  exports: [CargosServicio],
})
export class CargosModulo {}
