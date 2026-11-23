import { Inject, Injectable } from '@nestjs/common';
import type { EstadoHallazgo, RespuestaPanelArea, RiesgoHallazgo } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { fechaDeNegocio, formatearFechaNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { armarPanelArea } from '../../dominio/panel-area.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/**
 * Panel de la propia área del Auditado: solo los hallazgos de los cargos de los que es titular o suplente, de informes
 * emitidos (el mismo alcance que su lista de hallazgos). No muestra nada de otras áreas ni cifras gerenciales.
 */
@Injectable()
export class PanelAreaServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private dia(momento: Date): string {
    return formatearFechaNegocio(fechaDeNegocio(momento, this.configuracion.zonaHoraria));
  }

  async consultar(actor: Actor): Promise<RespuestaPanelArea> {
    const hoy = this.dia(this.reloj.ahora());
    const [filtro, cargoIds, configuracion] = await Promise.all([
      this.alcance.filtroHallazgos(actor),
      this.alcance.cargosDelActor(actor),
      this.prisma.configuracionAuditoria.findUniqueOrThrow({
        where: { id: 1 },
        select: { diasPorVencer: true },
      }),
    ]);
    const [filas, cargos] = await Promise.all([
      this.prisma.hallazgo.findMany({
        where: filtro,
        select: {
          id: true,
          codigo: true,
          titulo: true,
          estado: true,
          riesgo: true,
          cargoId: true,
          fechaCompromiso: true,
          cerradoEl: true,
          cantidadReprogramaciones: true,
          creadoEn: true,
          informe: { select: { emitidoEn: true } },
        },
      }),
      this.prisma.cargo.findMany({
        where: { id: { in: cargoIds } },
        select: { area: true },
        orderBy: { area: 'asc' },
      }),
    ]);

    return armarPanelArea(
      filas.map((fila) => ({
        id: fila.id,
        codigo: fila.codigo,
        titulo: fila.titulo,
        estado: fila.estado as EstadoHallazgo,
        riesgo: fila.riesgo as RiesgoHallazgo,
        cargoId: fila.cargoId,
        fechaCompromiso: fila.fechaCompromiso ? formatearFechaNegocio(fila.fechaCompromiso) : null,
        cerradoEl: fila.cerradoEl ? formatearFechaNegocio(fila.cerradoEl) : null,
        cantidadReprogramaciones: fila.cantidadReprogramaciones,
        emitidoEl: this.dia(fila.informe.emitidoEn ?? fila.creadoEn),
      })),
      { hoy, diasPorVencer: configuracion.diasPorVencer },
      cargos.map((cargo) => cargo.area),
    );
  }
}
