import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';

/**
 * Aviso por correo a los responsables vigentes de un área (RF-51, RF-49): el titular del cargo y quienes lo
 * suplen. Sale por la bandeja de salida, en la misma transacción que el cambio que lo origina.
 */
@Injectable()
export class AvisoResponsableServicio {
  constructor(private readonly avisos: AvisosServicio) {}

  async avisar(
    tx: Prisma.TransactionClient,
    cargoId: string,
    asunto: string,
    mensaje: string,
  ): Promise<void> {
    await this.avisos.avisarDirecto({ asunto, parrafos: [mensaje], para: { cargoId } }, tx);
  }
}
