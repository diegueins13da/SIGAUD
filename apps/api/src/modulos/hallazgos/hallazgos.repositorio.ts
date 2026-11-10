import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ConsultaHallazgos } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

const RELACIONES_RESUMEN = {
  informe: { select: { id: true, codigo: true } },
  cargo: { select: { id: true, area: true } },
} satisfies Prisma.HallazgoInclude;

const RELACIONES_DETALLE = {
  ...RELACIONES_RESUMEN,
  reincidenciaDe: { select: { id: true, codigo: true } },
  planesAccion: { orderBy: { enviadoEn: 'desc' } },
  entregable: {
    include: {
      evidencias: {
        where: { eliminadoEn: null },
        orderBy: [{ nombreBase: 'asc' }, { version: 'asc' }],
      },
    },
  },
  reprogramaciones: { orderBy: { fechaOrigen: 'asc' } },
  riesgosAsumidos: { orderBy: { solicitadoEn: 'desc' } },
  verificacionPosterior: true,
  eventos: { orderBy: { ocurridoEn: 'asc' } },
} satisfies Prisma.HallazgoInclude;

export type HallazgoResumen = Prisma.HallazgoGetPayload<{ include: typeof RELACIONES_RESUMEN }>;
export type HallazgoDetalle = Prisma.HallazgoGetPayload<{ include: typeof RELACIONES_DETALLE }>;

/**
 * Acceso a los hallazgos. Toda consulta recibe el `Actor` y le aplica su alcance por fila: quien
 * no tiene alcance sobre un hallazgo recibe "no encontrado", sin saber si existe (08 §3).
 */
@Injectable()
export class HallazgosRepositorio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
  ) {}

  async listar(
    actor: Actor,
    consulta: ConsultaHallazgos,
  ): Promise<{ filas: HallazgoResumen[]; total: number }> {
    const donde: Prisma.HallazgoWhereInput = {
      AND: [await this.alcance.filtroHallazgos(actor), filtrosDe(consulta)],
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.hallazgo.count({ where: donde }),
      this.prisma.hallazgo.findMany({
        where: donde,
        include: RELACIONES_RESUMEN,
        orderBy: [{ fechaCompromiso: { sort: 'asc', nulls: 'last' } }, { codigo: 'asc' }],
        skip: (consulta.pagina - 1) * consulta.tamanoPagina,
        take: consulta.tamanoPagina,
      }),
    ]);
    return { filas, total };
  }

  async obtener(actor: Actor, id: string): Promise<HallazgoDetalle> {
    const hallazgo = await this.prisma.hallazgo.findFirst({
      where: { AND: [{ id }, await this.alcance.filtroHallazgos(actor)] },
      include: RELACIONES_DETALLE,
    });
    if (!hallazgo) throw new ErrorNoEncontrado('El hallazgo no existe');
    return hallazgo;
  }
}

function filtrosDe(consulta: ConsultaHallazgos): Prisma.HallazgoWhereInput {
  return {
    ...(consulta.estado ? { estado: { in: consulta.estado } } : {}),
    ...(consulta.origen ? { origen: consulta.origen } : {}),
    ...(consulta.informeId ? { informeId: consulta.informeId } : {}),
    ...(consulta.cargoId ? { cargoId: consulta.cargoId } : {}),
    ...(consulta.riesgo ? { riesgo: consulta.riesgo } : {}),
  };
}
