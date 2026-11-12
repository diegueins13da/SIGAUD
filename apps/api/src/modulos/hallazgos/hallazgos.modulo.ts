import { Module } from '@nestjs/common';
import { HallazgosControlador } from './hallazgos.controlador.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { HallazgosServicio } from './hallazgos.servicio.js';
import { RespuestaHallazgoServicio } from './respuesta-hallazgo.servicio.js';
import { RiesgoAsumidoServicio } from './riesgo-asumido.servicio.js';

@Module({
  controllers: [HallazgosControlador],
  providers: [
    HallazgosRepositorio,
    HallazgosServicio,
    RespuestaHallazgoServicio,
    RiesgoAsumidoServicio,
  ],
  exports: [HallazgosRepositorio],
})
export class HallazgosModulo {}
