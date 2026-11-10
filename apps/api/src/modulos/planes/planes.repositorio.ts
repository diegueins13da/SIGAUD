import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

const RELACIONES_DETALLE = {
  capacidad: true,
  _count: { select: { unidades: true, actividades: { where: { eliminadoEn: null } } } },
} satisfies Prisma.PlanAuditoriaInclude;

export type PlanResumen = Prisma.PlanAuditoriaGetPayload<object>;
export type PlanDetalle = Prisma.PlanAuditoriaGetPayload<{ include: typeof RELACIONES_DETALLE }>;

/** Acceso a los PAAR con el alcance por fila del `Actor` (08 §3). */
@Injectable()
export class PlanesRepositorio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
  ) {}

  /** Los años del PAAR visibles para la persona, del más reciente al más antiguo. */
  listar(actor: Actor): Promise<PlanResumen[]> {
    return this.prisma.planAuditoria.findMany({
      where: this.alcance.filtroPlanes(actor),
      orderBy: { anio: 'desc' },
    });
  }

  async obtenerPorAnio(actor: Actor, anio: number): Promise<PlanDetalle> {
    const plan = await this.prisma.planAuditoria.findFirst({
      where: { AND: [{ anio }, this.alcance.filtroPlanes(actor)] },
      include: RELACIONES_DETALLE,
    });
    if (!plan) throw new ErrorNoEncontrado('El plan no existe');
    return plan;
  }
}
