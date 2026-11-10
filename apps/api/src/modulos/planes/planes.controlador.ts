import { Controller, Get, Param } from '@nestjs/common';
import { esquemaAnioPlan } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ActorActual } from '../../comun/actor-actual.js';
import { formatearFechaNegocio } from '../../comun/fechas.js';
import { RequierePermiso } from '../../comun/permisos.js';
import { TuberiaZod } from '../../comun/tuberia-zod.js';
import { PlanesRepositorio, type PlanResumen } from './planes.repositorio.js';

function presentarResumenPlan(plan: PlanResumen) {
  return {
    anio: plan.anio,
    estado: plan.estado,
    numeroActaAprobacion: plan.numeroActaAprobacion,
    enviadoEn: plan.enviadoEn ? formatearFechaNegocio(plan.enviadoEn) : null,
    version: plan.version,
  };
}

/** Consulta del PAAR (05 §4.4). La creación y edición llegan con T-401 a T-413. */
@Controller('planes')
export class PlanesControlador {
  constructor(private readonly planes: PlanesRepositorio) {}

  @RequierePermiso('plan.ver')
  @Get()
  async listar(@ActorActual() actor: Actor) {
    return { datos: (await this.planes.listar(actor)).map(presentarResumenPlan) };
  }

  @RequierePermiso('plan.ver')
  @Get(':anio')
  async obtener(
    @ActorActual() actor: Actor,
    @Param('anio', new TuberiaZod(esquemaAnioPlan)) anio: number,
  ) {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    return {
      datos: {
        ...presentarResumenPlan(plan),
        origen: plan.origen,
        contexto: plan.contexto,
        objetivos: plan.objetivos,
        brechas: plan.brechas,
        capacidad: plan.capacidad,
        cantidadUnidades: plan._count.unidades,
        cantidadActividades: plan._count.actividades,
      },
    };
  }
}
