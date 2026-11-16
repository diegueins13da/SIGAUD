import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ConsultaBitacora, FilaBitacora } from '@sigaud/shared';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/** Tope de filas de una exportación: más que eso se filtra por fechas. */
export const MAXIMO_EXPORTACION_BITACORA = 50_000;

/**
 * Consulta de la bitácora del sistema (RF-105, 08 §7): quién hizo qué y cuándo, con filtros, paginada y exportable.
 * Es solo lectura: la tabla es de solo inserción y el servicio nunca la modifica. Los secretos ya se ocultaron al
 * registrar (`ocultarSecretos`), así que aquí no hay nada que filtrar.
 */
@Injectable()
export class BitacoraConsultaServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  /** Instante en que empieza un día de negocio (medianoche de la zona horaria de la cooperativa). */
  private inicioDelDia(dia: string): Date {
    const referencia = new Date(`${dia}T12:00:00Z`);
    // Desfase de la zona horaria en ese día: la diferencia entre la hora local y la UTC.
    const local = new Date(
      referencia.toLocaleString('en-US', { timeZone: this.configuracion.zonaHoraria }),
    );
    const desfase =
      local.getTime() - new Date(referencia.toLocaleString('en-US', { timeZone: 'UTC' })).getTime();
    return new Date(new Date(`${dia}T00:00:00Z`).getTime() - desfase);
  }

  private filtro(consulta: ConsultaBitacora): Prisma.BitacoraWhereInput {
    const condiciones: Prisma.BitacoraWhereInput[] = [];
    if (consulta.accion) {
      condiciones.push({ accion: { contains: consulta.accion, mode: 'insensitive' } });
    }
    if (consulta.actor) {
      condiciones.push({ nombreActor: { contains: consulta.actor, mode: 'insensitive' } });
    }
    if (consulta.entidad) condiciones.push({ entidad: consulta.entidad });
    if (consulta.desde)
      condiciones.push({ ocurridoEn: { gte: this.inicioDelDia(consulta.desde) } });
    if (consulta.hasta) {
      const siguiente = new Date(`${consulta.hasta}T12:00:00Z`);
      siguiente.setUTCDate(siguiente.getUTCDate() + 1);
      condiciones.push({
        ocurridoEn: { lt: this.inicioDelDia(siguiente.toISOString().slice(0, 10)) },
      });
    }
    return condiciones.length === 0 ? {} : { AND: condiciones };
  }

  private presentar(fila: {
    id: bigint;
    ocurridoEn: Date;
    nombreActor: string | null;
    rolActor: string | null;
    ip: string | null;
    accion: string;
    entidad: string | null;
    entidadId: string | null;
    antes: Prisma.JsonValue | null;
    despues: Prisma.JsonValue | null;
  }): FilaBitacora {
    return {
      id: fila.id.toString(),
      ocurridoEn: fila.ocurridoEn.toISOString(),
      nombreActor: fila.nombreActor,
      rolActor: fila.rolActor,
      ip: fila.ip,
      accion: fila.accion,
      entidad: fila.entidad,
      entidadId: fila.entidadId,
      antes: fila.antes,
      despues: fila.despues,
    };
  }

  async listar(consulta: ConsultaBitacora): Promise<{ filas: FilaBitacora[]; total: number }> {
    const where = this.filtro(consulta);
    const [filas, total] = await Promise.all([
      this.prisma.bitacora.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (consulta.pagina - 1) * consulta.tamanoPagina,
        take: consulta.tamanoPagina,
      }),
      this.prisma.bitacora.count({ where }),
    ]);
    return { filas: filas.map((fila) => this.presentar(fila)), total };
  }

  /** Todo lo filtrado, hasta el tope, del más reciente al más antiguo. */
  async todo(consulta: ConsultaBitacora): Promise<{ filas: FilaBitacora[]; truncado: boolean }> {
    const filas = await this.prisma.bitacora.findMany({
      where: this.filtro(consulta),
      orderBy: { id: 'desc' },
      take: MAXIMO_EXPORTACION_BITACORA + 1,
    });
    return {
      filas: filas.slice(0, MAXIMO_EXPORTACION_BITACORA).map((fila) => this.presentar(fila)),
      truncado: filas.length > MAXIMO_EXPORTACION_BITACORA,
    };
  }

  /** Las acciones distintas que hay, para el filtro de la pantalla. */
  async acciones(): Promise<string[]> {
    const filas = await this.prisma.bitacora.findMany({
      distinct: ['accion'],
      select: { accion: true },
      orderBy: { accion: 'asc' },
    });
    return filas.map((fila) => fila.accion);
  }
}
