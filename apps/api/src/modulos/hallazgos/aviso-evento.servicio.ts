import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../../comun/actor.js';
import { formatearFechaNegocio } from '../../comun/fechas.js';
import { avisoPorEventoDeHallazgo } from '../../dominio/aviso-evento-hallazgo.js';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';

/**
 * Avisa por correo y por la campana lo que pasa en un hallazgo cuando el servicio registra su evento: las decisiones
 * que vuelven al área (y al auditor dueño). Sale dentro de la misma transacción, así que si el cambio se deshace, el
 * aviso no sale. La tabla de eventos y sus textos está en `dominio/aviso-evento-hallazgo.ts`.
 */
@Injectable()
export class AvisoEventoHallazgoServicio {
  constructor(private readonly avisos: AvisosServicio) {}

  async alRegistrar(
    tx: Prisma.TransactionClient,
    hallazgoId: string,
    tipo: string,
    actor: Actor,
  ): Promise<void> {
    const hallazgo = await tx.hallazgo.findUnique({
      where: { id: hallazgoId },
      select: {
        codigo: true,
        titulo: true,
        cargoId: true,
        levantadoPor: true,
        fechaCompromiso: true,
      },
    });
    if (!hallazgo) return;
    const aviso = avisoPorEventoDeHallazgo(tipo, {
      codigo: hallazgo.codigo,
      titulo: hallazgo.titulo,
      fechaCompromiso: hallazgo.fechaCompromiso
        ? formatearFechaNegocio(hallazgo.fechaCompromiso)
        : null,
      nombreActor: actor.nombreCompleto,
    });
    if (!aviso) return;
    // Quien ejecuta la acción no necesita que se le avise de lo que acaba de hacer.
    const dueno =
      aviso.destino === 'area_y_dueno' && hallazgo.levantadoPor !== actor.usuarioId
        ? [hallazgo.levantadoPor]
        : [];
    await this.avisos.avisarDirecto(
      {
        asunto: aviso.asunto,
        parrafos: [aviso.mensaje],
        para: { cargoId: hallazgo.cargoId, usuarioIds: dueno },
        enlace: { texto: 'Abrir el hallazgo', ruta: `/hallazgos/${hallazgoId}` },
      },
      tx,
    );
  }
}
