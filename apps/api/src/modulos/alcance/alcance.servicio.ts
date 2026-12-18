import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../../comun/actor.js';
import { fechaDeNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';

/**
 * Filtro que no coincide con ninguna fila. Es lo que recibe quien no tiene alcance sobre un tipo de
 * dato (por ejemplo, el Administrador sobre el contenido de auditoría, SoD-2): cualquier consulta
 * con este filtro devuelve vacío o "no encontrado".
 */
const NADA = { id: { in: [] as string[] } };

/**
 * Alcance de datos por fila (02 §1, 08 §3): qué filas puede ver cada persona según su rol. Los
 * repositorios reciben el `Actor` y combinan estos filtros con los de la consulta, de modo que el
 * alcance se aplica siempre en el acceso a datos y nunca solo en el controlador (07 §3.5).
 *
 * | Rol | Hallazgos | Informes | PAAR |
 * |---|---|---|---|
 * | Auditor y Jefatura | todos | todos | todos |
 * | Gerencia y órgano aprobador | los de informes emitidos | los emitidos | los aprobados y enviados (no los borradores) |
 * | Auditado | los de sus cargos (titular o suplente vigente) y de informes emitidos | los emitidos con hallazgos de sus cargos | ninguno |
 * | Administrador | ninguno (SoD-2) | ninguno | ninguno |
 *
 * Una fila eliminada lógicamente no la ve nadie.
 */
@Injectable()
export class AlcanceDatosServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  /** Cargos de los que la persona es titular o suplente vigente en este momento. */
  async cargosDelActor(actor: Actor): Promise<string[]> {
    const hoy = fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria);
    const [titulares, suplencias] = await Promise.all([
      this.prisma.titularCargo.findMany({
        where: {
          usuarioId: actor.usuarioId,
          desde: { lte: hoy },
          OR: [{ hasta: null }, { hasta: { gte: hoy } }],
        },
        select: { cargoId: true },
      }),
      this.prisma.suplencia.findMany({
        where: {
          usuarioId: actor.usuarioId,
          desde: { lte: hoy },
          hasta: { gte: hoy },
          terminadaEn: null,
        },
        select: { cargoId: true },
      }),
    ]);
    return [...new Set([...titulares, ...suplencias].map((fila) => fila.cargoId))];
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

  async filtroHallazgos(actor: Actor): Promise<Prisma.HallazgoWhereInput> {
    const vigente: Prisma.HallazgoWhereInput = { eliminadoEn: null };
    const informeEmitido: Prisma.InformeAuditoriaWhereInput = {
      estado: 'emitido',
      eliminadoEn: null,
    };
    switch (actor.rolBase) {
      case 'auditor':
      case 'jefatura_auditoria':
        return { ...vigente, informe: { eliminadoEn: null } };
      case 'gerencia':
      case 'organo_aprobador':
        return { ...vigente, informe: informeEmitido };
      case 'auditado':
        return {
          ...vigente,
          cargoId: { in: await this.cargosDelActor(actor) },
          informe: informeEmitido,
        };
      case 'administrador':
      case 'usuario':
        return NADA;
    }
  }

  async filtroInformes(actor: Actor): Promise<Prisma.InformeAuditoriaWhereInput> {
    const vigente: Prisma.InformeAuditoriaWhereInput = { eliminadoEn: null };
    switch (actor.rolBase) {
      case 'auditor':
      case 'jefatura_auditoria':
        return vigente;
      case 'gerencia':
      case 'organo_aprobador':
        return { ...vigente, estado: 'emitido' };
      case 'auditado':
        return {
          ...vigente,
          estado: 'emitido',
          hallazgos: {
            some: { eliminadoEn: null, cargoId: { in: await this.cargosDelActor(actor) } },
          },
        };
      case 'administrador':
      case 'usuario':
        return NADA;
    }
  }

  filtroPlanes(actor: Actor): Prisma.PlanAuditoriaWhereInput {
    switch (actor.rolBase) {
      case 'auditor':
      case 'jefatura_auditoria':
        return { eliminadoEn: null };
      case 'gerencia':
      case 'organo_aprobador':
        // Un borrador aún es trabajo interno de Auditoría: se consulta desde su aprobación (Q-11).
        return { eliminadoEn: null, estado: { in: ['aprobado', 'enviado'] } };
      case 'auditado':
      case 'administrador':
      case 'usuario':
        return NADA;
    }
  }
}
