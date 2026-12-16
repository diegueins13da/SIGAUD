import { Injectable } from '@nestjs/common';
import type {
  ConsultaNotificaciones,
  RespuestaListaNotificaciones,
  RespuestaNotificacion,
} from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';

export interface NotificacionNueva {
  readonly tipo: string;
  readonly titulo: string;
  readonly cuerpo: string;
  readonly enlace?: string;
}

/**
 * Notificaciones dentro de la aplicación, la campana (RF-72). Cada persona ve y marca solo las suyas: una
 * notificación ajena responde como si no existiera.
 */
@Injectable()
export class NotificacionesAppServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
  ) {}

  async listar(
    actor: Actor,
    consulta: ConsultaNotificaciones,
  ): Promise<RespuestaListaNotificaciones> {
    const [filas, noLeidas] = await Promise.all([
      this.prisma.notificacion.findMany({
        where: { usuarioId: actor.usuarioId, ...(consulta.noLeidas ? { leidaEn: null } : {}) },
        orderBy: [{ creadoEn: 'desc' }, { id: 'asc' }],
        take: consulta.limite,
      }),
      this.prisma.notificacion.count({ where: { usuarioId: actor.usuarioId, leidaEn: null } }),
    ]);
    return {
      datos: filas.map((fila): RespuestaNotificacion => ({
        id: fila.id,
        tipo: fila.tipo,
        titulo: fila.titulo,
        cuerpo: fila.cuerpo,
        enlace: fila.enlace,
        leida: fila.leidaEn !== null,
        creadaEn: fila.creadoEn.toISOString(),
      })),
      noLeidas,
    };
  }

  /** Marca una notificación como leída; si ya lo estaba, no cambia la hora en que se leyó. */
  async marcarLeida(id: string, actor: Actor): Promise<void> {
    const propia = await this.prisma.notificacion.findFirst({
      where: { id, usuarioId: actor.usuarioId },
      select: { id: true },
    });
    if (!propia) throw new ErrorNoEncontrado('La notificación no existe');
    await this.prisma.notificacion.updateMany({
      where: { id, leidaEn: null },
      data: { leidaEn: this.reloj.ahora() },
    });
  }

  /** Marca como leídas las notificaciones que apuntan a algo ya resuelto (H-N1). */
  async marcarResueltas(enlace: string, cliente: ClienteBaseDatos = this.prisma): Promise<void> {
    await cliente.notificacion.updateMany({
      where: { enlace, leidaEn: null },
      data: { leidaEn: this.reloj.ahora() },
    });
  }

  async marcarTodasLeidas(actor: Actor): Promise<void> {
    await this.prisma.notificacion.updateMany({
      where: { usuarioId: actor.usuarioId, leidaEn: null },
      data: { leidaEn: this.reloj.ahora() },
    });
  }

  /**
   * Crea la notificación para cada persona, dentro de la transacción del cambio que la origina. Las personas
   * se buscan por su correo: el titular de un cargo puede no tener cuenta en SIGAUD y entonces solo recibe el
   * correo.
   */
  async crearParaCorreos(
    correos: readonly string[],
    notificacion: NotificacionNueva,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<number> {
    if (correos.length === 0) return 0;
    const usuarios = await cliente.usuario.findMany({
      where: {
        activo: true,
        OR: correos.map((correo) => ({ correo: { equals: correo, mode: 'insensitive' as const } })),
      },
      select: { id: true },
    });
    // H-N2: no se repite un aviso que la persona todavía no ha leído (mismo tipo, título y enlace).
    const repetidas = await cliente.notificacion.findMany({
      where: {
        usuarioId: { in: usuarios.map((usuario) => usuario.id) },
        tipo: notificacion.tipo,
        titulo: notificacion.titulo,
        enlace: notificacion.enlace ?? null,
        leidaEn: null,
      },
      select: { usuarioId: true },
    });
    const yaAvisadas = new Set(repetidas.map((fila) => fila.usuarioId));
    const nuevas = usuarios.filter((usuario) => !yaAvisadas.has(usuario.id));
    if (nuevas.length === 0) return 0;
    const resultado = await cliente.notificacion.createMany({
      data: nuevas.map((usuario) => ({
        usuarioId: usuario.id,
        tipo: notificacion.tipo,
        titulo: notificacion.titulo,
        cuerpo: notificacion.cuerpo,
        enlace: notificacion.enlace ?? null,
      })),
    });
    return resultado.count;
  }
}
