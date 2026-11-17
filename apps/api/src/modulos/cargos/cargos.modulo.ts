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
})
export class CargosModulo {}
