import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AvisosServicio } from '../notificaciones/avisos.servicio.js';

/** Quién debe decidir: el auditor dueño del hallazgo o las personas de un rol. */
export type AprobadorDeHallazgo = 'dueno' | 'jefatura_auditoria' | 'gerencia';

/**
 * Aviso «tiene una solicitud por aprobar» (regla `solicitud_aprobacion`, RF-70) cuando un hallazgo pasa a
 * esperar la decisión de alguien: el plan de acción, el riesgo asumido, las evidencias, el cierre o una
 * reprogramación. Sale en la misma transacción que el cambio de estado.
 */
@Injectable()
export class AvisoAprobacionServicio {
  constructor(private readonly avisos: AvisosServicio) {}

  async solicitar(
    tx: Prisma.TransactionClient,
    hallazgoId: string,
    aprobador: AprobadorDeHallazgo,
    asunto: string,
  ): Promise<void> {
    const hallazgo = await tx.hallazgo.findUnique({
      where: { id: hallazgoId },
      select: { codigo: true, titulo: true, levantadoPor: true },
    });
    if (!hallazgo) return;
    await this.avisos.avisarPorRegla(
      {
        regla: 'solicitud_aprobacion',
        valores: { codigo: hallazgo.codigo },
        para:
          aprobador === 'dueno' ? { usuarioIds: [hallazgo.levantadoPor] } : { roles: [aprobador] },
        detalle: `Hallazgo ${hallazgo.codigo} (${hallazgo.titulo}): ${asunto}`,
        enlace: { texto: 'Revisar el hallazgo', ruta: `/hallazgos/${hallazgoId}` },
      },
      tx,
    );
  }
}
