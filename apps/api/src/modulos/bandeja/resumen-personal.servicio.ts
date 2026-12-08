import { Inject, Injectable } from '@nestjs/common';
import type { EstadoHallazgo, ResumenPersonal } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import {
  resumenDelArea,
  resumenDelAuditor,
  type HallazgoPersonal,
} from '../../dominio/resumen-personal.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/**
 * Resumen personal de la bandeja (B2, B4 y B5): el estado de lo propio. El auditor ve los hallazgos que levantó; el
 * área auditada, los de los cargos de los que es titular o suplente. Nunca compara personas entre sí.
 */
@Injectable()
export class ResumenPersonalServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private dia(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  async consultar(actor: Actor): Promise<ResumenPersonal> {
    const hoy = this.dia(this.reloj.ahora());
    const sinResumen: ResumenPersonal = { hoy, auditor: null, area: null };
    const delAuditor = actor.rolBase === 'auditor' || actor.rolBase === 'jefatura_auditoria';
    if (!delAuditor && actor.rolBase !== 'auditado') return sinResumen;

    const cargos = delAuditor ? [] : await this.alcance.cargosDelActor(actor);
    if (!delAuditor && cargos.length === 0) return { ...sinResumen, area: resumenDelArea([], hoy) };
    const filas = await this.prisma.hallazgo.findMany({
      where: {
        eliminadoEn: null,
        // El auditor ve también los suyos en un informe aún en borrador (ADR-052, B2); el área solo lo emitido.
        informe: delAuditor ? { eliminadoEn: null } : { estado: 'emitido', eliminadoEn: null },
        ...(delAuditor ? { levantadoPor: actor.usuarioId } : { cargoId: { in: cargos } }),
      },
      select: {
        id: true,
        codigo: true,
        titulo: true,
        estado: true,
        fechaCompromiso: true,
        cerradoEl: true,
        cantidadReprogramaciones: true,
        actualizadoEn: true,
      },
    });
    const ids = filas.map((fila) => fila.id);
    const ultimos = ids.length
      ? await this.prisma.eventoHallazgo.groupBy({
          by: ['hallazgoId'],
          where: { hallazgoId: { in: ids } },
          _max: { ocurridoEn: true },
        })
      : [];
    const ultimoMovimiento = new Map(
      ultimos.map((fila) => [fila.hallazgoId, fila._max.ocurridoEn]),
    );

    const hallazgos: HallazgoPersonal[] = filas.map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      titulo: fila.titulo,
      estado: fila.estado as EstadoHallazgo,
      fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
      cerradoEl: fila.cerradoEl ? formatearFechaNegocio(fila.cerradoEl) : null,
      reprogramaciones: fila.cantidadReprogramaciones,
      enEstadoDesde: this.dia(ultimoMovimiento.get(fila.id) ?? fila.actualizadoEn),
    }));

    return delAuditor
      ? { ...sinResumen, auditor: resumenDelAuditor(hallazgos, hoy) }
      : { ...sinResumen, area: resumenDelArea(hallazgos, hoy) };
  }
}
