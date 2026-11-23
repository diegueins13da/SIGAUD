import { Module } from '@nestjs/common';
import { AvisoEventoHallazgoServicio } from './aviso-evento.servicio.js';
import { AvisoAprobacionServicio } from './aviso-aprobacion.servicio.js';
import { AvisoResponsableServicio } from './aviso-responsable.servicio.js';
import { VerificacionPosteriorServicio } from './verificacion-posterior.servicio.js';
import { CierreHallazgoServicio } from './cierre-hallazgo.servicio.js';
import { EvidenciasControlador } from './evidencias.controlador.js';
import { EvidenciasServicio } from './evidencias.servicio.js';
import { HallazgosControlador } from './hallazgos.controlador.js';
import { HallazgosRepositorio } from './hallazgos.repositorio.js';
import { HallazgosServicio } from './hallazgos.servicio.js';
import { ReprogramacionesControlador } from './reprogramaciones.controlador.js';
import { ReprogramacionServicio } from './reprogramacion.servicio.js';
import { RespuestaHallazgoServicio } from './respuesta-hallazgo.servicio.js';
import { RiesgoAsumidoServicio } from './riesgo-asumido.servicio.js';

@Module({
  controllers: [HallazgosControlador, EvidenciasControlador, ReprogramacionesControlador],
  providers: [
    HallazgosRepositorio,
    HallazgosServicio,
    RespuestaHallazgoServicio,
    RiesgoAsumidoServicio,
    EvidenciasServicio,
    CierreHallazgoServicio,
    ReprogramacionServicio,
    VerificacionPosteriorServicio,
    AvisoResponsableServicio,
    AvisoAprobacionServicio,
    AvisoEventoHallazgoServicio,
  ],
  exports: [HallazgosRepositorio],
})
export class HallazgosModulo {}
