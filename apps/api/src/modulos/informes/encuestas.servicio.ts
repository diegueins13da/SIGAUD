import { Injectable } from '@nestjs/common';
import type { EntradaResponderEncuesta, RespuestaEncuestaDelArea } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { ErrorDeConflicto, ErrorNoEncontrado } from '../../comun/errores.js';
import { Reloj } from '../../comun/reloj.js';
import { AlcanceDatosServicio } from '../alcance/alcance.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { BitacoraServicio } from '../bitacora/bitacora.servicio.js';

/**
 * Encuesta de satisfacción del área auditada (RF-35): una por área con hallazgos, creada al emitir el
 * informe. La responde el titular o suplente vigente del área. La respuesta guarda quién la dio solo para
 * evitar duplicados; la vista de auditoría nunca la expone (04 §encuestas).
 */
@Injectable()
export class EncuestasServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly bitacora: BitacoraServicio,
    private readonly alcance: AlcanceDatosServicio,
    private readonly reloj: Reloj,
  ) {}

  /** Las encuestas de las áreas de la persona en este informe emitido. */
  async delInforme(informeId: string, actor: Actor): Promise<RespuestaEncuestaDelArea[]> {
    const cargos = await this.alcance.cargosDelActor(actor);
    const encuestas = await this.prisma.encuesta.findMany({
      where: {
        informeId,
        cargoId: { in: cargos },
        informe: { estado: 'emitido', eliminadoEn: null },
      },
      include: { cargo: { select: { area: true } } },
      orderBy: { cargo: { area: 'asc' } },
    });
    return encuestas.map((encuesta) => ({
      id: encuesta.id,
      area: encuesta.cargo.area,
      respondida: encuesta.respondidaEn !== null,
    }));
  }

  async responder(id: string, entrada: EntradaResponderEncuesta, actor: Actor): Promise<void> {
    const cargos = await this.alcance.cargosDelActor(actor);
    await this.prisma.$transaction(async (tx) => {
      // Una encuesta ajena responde como si no existiera.
      const encuesta = await tx.encuesta.findFirst({
        where: { id, cargoId: { in: cargos }, informe: { estado: 'emitido', eliminadoEn: null } },
        include: { informe: { select: { codigo: true } } },
      });
      if (!encuesta) throw new ErrorNoEncontrado('La encuesta no existe');
      const { count } = await tx.encuesta.updateMany({
        where: { id, respondidaEn: null },
        data: {
          claridad: entrada.claridad,
          utilidad: entrada.utilidad,
          conducta: entrada.conducta,
          comentario: entrada.comentario ?? null,
          respondidaPor: actor.usuarioId,
          respondidaEn: this.reloj.ahora(),
        },
      });
      if (count === 0) {
        throw new ErrorDeConflicto('TRANSICION_INVALIDA', 'La encuesta ya fue respondida');
      }
      // La bitácora no guarda las calificaciones ni quién las dio: la encuesta es anónima para auditoría.
      await this.bitacora.registrar(
        {
          accion: 'encuesta.respondida',
          entidad: 'encuestas',
          entidadId: id,
          despues: { informe: encuesta.informe.codigo },
        },
        tx,
      );
    });
  }
}
