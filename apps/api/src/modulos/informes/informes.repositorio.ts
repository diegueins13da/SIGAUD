import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ConsultaInformes } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

const RELACIONES_DETALLE = {
  actividad: { select: { codigo: true, nombre: true } },
  papelesTrabajo: { where: { eliminadoEn: null }, orderBy: { subidoEn: 'asc' } },
  reunionCierre: true,
  distribuciones: true,
  _count: { select: { hallazgos: { where: { eliminadoEn: null } } } },
} satisfies Prisma.InformeAuditoriaInclude;

export type InformeResumen = Prisma.InformeAuditoriaGetPayload<object>;
export type InformeDetalle = Prisma.InformeAuditoriaGetPayload<{
  include: typeof RELACIONES_DETALLE;
}>;

/** Acceso a los informes de auditoría con el alcance por fila del `Actor` (08 §3). */
@Injectable()
export class InformesRepositorio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
  ) {}

  async listar(
    actor: Actor,
    consulta: ConsultaInformes,
  ): Promise<{ filas: InformeResumen[]; total: number }> {
    const donde: Prisma.InformeAuditoriaWhereInput = {
      AND: [
        await this.alcance.filtroInformes(actor),
        {
          ...(consulta.estado ? { estado: { in: consulta.estado } } : {}),
          ...(consulta.origen ? { origen: consulta.origen } : {}),
        },
      ],
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.informeAuditoria.count({ where: donde }),
      this.prisma.informeAuditoria.findMany({
        where: donde,
        orderBy: [{ creadoEn: 'desc' }, { codigo: 'asc' }],
        skip: (consulta.pagina - 1) * consulta.tamanoPagina,
        take: consulta.tamanoPagina,
      }),
    ]);
    return { filas, total };
  }

  async obtener(actor: Actor, id: string): Promise<InformeDetalle> {
    const informe = await this.prisma.informeAuditoria.findFirst({
      where: { AND: [{ id }, await this.alcance.filtroInformes(actor)] },
      include: RELACIONES_DETALLE,
    });
    if (!informe) throw new ErrorNoEncontrado('El informe no existe');
    return informe;
  }
}
