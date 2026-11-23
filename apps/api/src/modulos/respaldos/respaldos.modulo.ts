import { Module } from '@nestjs/common';
import { RespaldosControlador } from './respaldos.controlador.js';
import { RespaldosServicio } from './respaldos.servicio.js';

/** Respaldos programados de la base de datos y su verificación (T-704). */
@Module({
  controllers: [RespaldosControlador],
  providers: [RespaldosServicio],
})
export class RespaldosModulo {}
