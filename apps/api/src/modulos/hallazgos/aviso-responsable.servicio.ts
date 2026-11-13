import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { fechaDeNegocio } from '../../comun/fechas.js';
import { Reloj } from '../../comun/reloj.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { BandejaSalidaServicio } from '../notificaciones/bandeja-salida.servicio.js';

const escaparHtml = (texto: string): string =>
  texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * Aviso por correo a los titulares y suplentes vigentes de un área (RF-51, RF-49). Sale por la bandeja de
 * salida, en la misma transacción que el cambio; las plantillas de correo definitivas llegan con T-601.
 */
@Injectable()
export class AvisoResponsableServicio {
  constructor(
    private readonly bandeja: BandejaSalidaServicio,
    private readonly reloj: Reloj,
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  async avisar(
    tx: Prisma.TransactionClient,
    cargoId: string,
    asunto: string,
    mensaje: string,
  ): Promise<void> {
    const hoy = fechaDeNegocio(this.reloj.ahora(), this.configuracion.zonaHoraria);
    const [titulares, suplencias] = await Promise.all([
      tx.titularCargo.findMany({
        where: { cargoId, desde: { lte: hoy }, OR: [{ hasta: null }, { hasta: { gte: hoy } }] },
        select: { usuarioId: true },
      }),
      tx.suplencia.findMany({
        where: { cargoId, desde: { lte: hoy }, hasta: { gte: hoy }, terminadaEn: null },
        select: { usuarioId: true },
      }),
    ]);
    const ids = [
      ...new Set(
        [...titulares, ...suplencias].flatMap((persona) =>
          persona.usuarioId === null ? [] : [persona.usuarioId],
        ),
      ),
    ];
    const usuarios = await tx.usuario.findMany({
      where: { id: { in: ids }, activo: true, correo: { not: null } },
      select: { correo: true },
    });
    const destinatarios = usuarios.flatMap((usuario) => (usuario.correo ? [usuario.correo] : []));
    if (destinatarios.length === 0) return;
    await this.bandeja.encolar(
      { destinatarios, asunto, html: `<p>${escaparHtml(mensaje)}</p>` },
      tx,
    );
  }
}
