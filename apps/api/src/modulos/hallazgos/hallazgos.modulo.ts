import { Module } from '@nestjs/common';
import { CierreHallazgoServicio } from './cierre-hallazgo.servicio.js';
import { EvidenciasControlador } from './evidencias.controlador.js';
import { EvidenciasServicio } from './evidencias.servicio.js';
import { HallazgosControlador } from './hallazgos.controlador.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { HallazgosServicio } from './hallazgos.servicio.js';
import { RespuestaHallazgoServicio } from './respuesta-hallazgo.servicio.js';
import { RiesgoAsumidoServicio } from './riesgo-asumido.servicio.js';

@Module({
  controllers: [HallazgosControlador, EvidenciasControlador],
  providers: [
    HallazgosRepositorio,
    HallazgosServicio,
    RespuestaHallazgoServicio,
    RiesgoAsumidoServicio,
    EvidenciasServicio,
    CierreHallazgoServicio,
  ],
  exports: [HallazgosRepositorio],
})
export class HallazgosModulo {}
