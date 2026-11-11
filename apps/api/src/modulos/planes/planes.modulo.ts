import { Module } from '@nestjs/common';
import { ActividadesServicio } from './actividades.servicio.js';
import { HistorialPlanServicio } from './historial-plan.servicio.js';
import { PlanesAnalisisServicio } from './planes-analisis.servicio.js';
import { PlanesControlador } from './planes.controlador.js';
import { PlanesRepositorio } from './planes.repositorio.js';
import { PlanesServicio } from './planes.servicio.js';
import { UnidadesServicio } from './unidades.servicio.js';

/** PAAR: consulta con alcance por fila y casos de uso del plan y de su matriz de riesgos (Hito 4). */
@Module({
  controllers: [PlanesControlador],
  providers: [
    PlanesRepositorio,
    PlanesServicio,
    UnidadesServicio,
    ActividadesServicio,
    PlanesAnalisisServicio,
    HistorialPlanServicio,
  ],
  exports: [
    PlanesRepositorio,
    PlanesServicio,
    UnidadesServicio,
    ActividadesServicio,
    PlanesAnalisisServicio,
  ],
})
export class PlanesModulo {}
