import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ConsultaInformes, RespuestaResultadoEncuesta } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { faltantesParaEmitir } from '../../dominio/informe.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';

const RELACIONES_DETALLE = {
  actividad: { select: { codigo: true, nombre: true } },
  papelesTrabajo: {
    where: { eliminadoEn: null },
    orderBy: { subidoEn: 'asc' },
    include: { archivo: { select: { tamanoBytes: true, sha256: true } } },
  },
  reunionCierre: true,
  distribuciones: true,
  _count: { select: { hallazgos: { where: { eliminadoEn: null } } } },
} satisfies Prisma.InformeAuditoriaInclude;

export type InformeResumen = Prisma.InformeAuditoriaGetPayload<object>;
export type InformeDetalle = Prisma.InformeAuditoriaGetPayload<{
  include: typeof RELACIONES_DETALLE;
}>;

/** Lo que necesita la pantalla del informe además de sus filas: nombres de personas y rol de su dueño. */
export interface InformeConContexto {
  readonly informe: InformeDetalle;
  readonly nombres: ReadonlyMap<string, string>;
  readonly duenoEsJefatura: boolean;
}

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

  /** El informe con los nombres de quienes intervinieron y si su dueño es de la Jefatura. */
  async obtenerConContexto(actor: Actor, id: string): Promise<InformeConContexto> {
    const informe = await this.obtener(actor, id);
    const ids = new Set<string>();
    if (informe.creadoPor) ids.add(informe.creadoPor);
    for (const papel of informe.papelesTrabajo) {
      ids.add(papel.subidoPor);
      if (papel.revisadoPor) ids.add(papel.revisadoPor);
    }
    return {
      informe,
      nombres: await this.nombresDe([...ids]),
      duenoEsJefatura: await this.esJefatura(informe.creadoPor),
    };
  }

  async nombresDe(ids: readonly string[]): Promise<Map<string, string>> {
    const usuarios = await this.prisma.usuario.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, nombreCompleto: true },
    });
    return new Map(usuarios.map((usuario) => [usuario.id, usuario.nombreCompleto]));
  }

  /** `true` si el usuario tiene el rol base de Jefatura de Auditoría (SoD-5). */
  async esJefatura(
    usuarioId: string | null,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<boolean> {
    if (usuarioId === null) return false;
    const asignacion = await cliente.rolUsuario.findUnique({
      where: { usuarioId },
      select: { rol: { select: { claveRolBase: true, clave: true } } },
    });
    return (asignacion?.rol.claveRolBase ?? asignacion?.rol.clave) === 'jefatura_auditoria';
  }

  /** Resultado agregado y anónimo de la encuesta de satisfacción del informe. */
  async resultadoEncuesta(informeId: string): Promise<RespuestaResultadoEncuesta> {
    const encuestas = await this.prisma.encuesta.findMany({
      where: { informeId },
      select: { claridad: true, utilidad: true, conducta: true, comentario: true },
    });
    const respondidas = encuestas.filter(
      (e) => e.claridad !== null && e.utilidad !== null && e.conducta !== null,
    );
    const promedio = (valores: (number | null)[]): number => {
      const presentes = valores.filter((v): v is number => v !== null);
      return Math.round((presentes.reduce((a, b) => a + b, 0) / presentes.length) * 10) / 10;
    };
    return {
      total: encuestas.length,
      respondidas: respondidas.length,
      promedios:
        respondidas.length === 0
          ? null
          : {
              claridad: promedio(respondidas.map((e) => e.claridad)),
              utilidad: promedio(respondidas.map((e) => e.utilidad)),
              conducta: promedio(respondidas.map((e) => e.conducta)),
            },
      comentarios: respondidas
        .map((e) => e.comentario?.trim() ?? '')
        .filter((comentario) => comentario !== ''),
    };
  }

  /** Papeles con visto bueno y reunión de cierre: lo que falta para emitir (RF-34). */
  async preparacion(informeId: string, cliente: ClienteBaseDatos = this.prisma) {
    const [papelesTotal, papelesRevisados, reunion] = await Promise.all([
      cliente.papelTrabajo.count({ where: { informeId, eliminadoEn: null } }),
      cliente.papelTrabajo.count({
        where: { informeId, eliminadoEn: null, revisadoEn: { not: null } },
      }),
      cliente.reunionCierre.findUnique({ where: { informeId }, select: { id: true } }),
    ]);
    const datos = { papelesTotal, papelesRevisados, reunionRegistrada: reunion !== null };
    const faltantes = faltantesParaEmitir(datos);
    return {
      papelesTotal,
      papelesRevisados,
      reunionCierre: reunion !== null,
      listo: faltantes.length === 0,
      faltantes,
    };
  }
}
