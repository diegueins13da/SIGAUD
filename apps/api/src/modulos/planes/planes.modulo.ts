import { Module } from '@nestjs/common';
import { ActividadesServicio } from './actividades.servicio.js';
import { AvisoPlanServicio } from './aviso-plan.servicio.js';
import { CargosControlador } from './cargos.controlador.js';
import { EjecucionServicio } from './ejecucion.servicio.js';
import { ExportacionPlanServicio } from './exportacion-plan.servicio.js';
import { HistorialPlanServicio } from './historial-plan.servicio.js';
import { ImportacionesControlador } from './importaciones.controlador.js';
import { ImportacionesServicio } from './importaciones.servicio.js';
import { IndicadoresServicio } from './indicadores.servicio.js';
import { PlanesAnalisisServicio } from './planes-analisis.servicio.js';
import { PlanesControlador } from './planes.controlador.js';
import { PlanesRepositorio } from './planes.repositorio.js';
import { PlanesServicio } from './planes.servicio.js';
import { SolicitudesCambioServicio } from './solicitudes-cambio.servicio.js';
import { UnidadesServicio } from './unidades.servicio.js';

/** PAAR: consulta con alcance por fila y casos de uso del plan y de su matriz de riesgos (Hito 4). */
@Module({
  controllers: [PlanesControlador, CargosControlador, ImportacionesControlador],
  providers: [
    PlanesRepositorio,
    PlanesServicio,
    UnidadesServicio,
    ActividadesServicio,
    SolicitudesCambioServicio,
    EjecucionServicio,
    IndicadoresServicio,
    PlanesAnalisisServicio,
    HistorialPlanServicio,
    AvisoPlanServicio,
    ExportacionPlanServicio,
    ImportacionesServicio,
  ],
  exports: [
    PlanesRepositorio,
    PlanesServicio,
    UnidadesServicio,
    ActividadesServicio,
    SolicitudesCambioServicio,
    PlanesAnalisisServicio,
    IndicadoresServicio,
  ],
})
export class PlanesModulo {}
