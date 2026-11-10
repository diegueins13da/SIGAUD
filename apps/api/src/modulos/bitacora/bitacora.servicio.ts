import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../../comun/actor.js';
import { ocultarSecretos } from '../../comun/ocultar-secretos.js';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';

/** Lo que se registra de una acción (08 §7). */
export interface EntradaBitacora {
  /** Acción en la forma `recurso.accion`, por ejemplo `informe.emitido` o `configuracion.actualizada`. */
  readonly accion: string;
  readonly entidad?: string;
  readonly entidadId?: string;
  /** Estado anterior de la entidad. Los campos secretos se ocultan antes de guardar. */
  readonly antes?: unknown;
  readonly despues?: unknown;
  /** Quién la ejecutó; `null` para las acciones del sistema (trabajos programados). */
  readonly actor?: Actor | null;
}

export interface ResultadoVerificacionBitacora {
  readonly valida: boolean;
  readonly revisadas: number;
  /** Primera fila cuya cadena de hashes no coincide; `null` si todo es correcto. */
  readonly idRoto: string | null;
}

interface FilaVerificacion {
  valida: boolean;
  revisadas: bigint;
  id_roto: bigint | null;
}

@Injectable()
export class BitacoraServicio {
  constructor(private readonly prisma: PrismaServicio) {}

  /**
   * Registra una acción en la bitácora. Dentro de un caso de uso se pasa el cliente de la
   * transacción para que el registro y el cambio de datos se confirmen o se deshagan juntos
   * (07 §3.3). El hash de la cadena lo calcula la base de datos.
   */
  async registrar(
    entrada: EntradaBitacora,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<void> {
    const actor = entrada.actor ?? null;
    await cliente.bitacora.create({
      data: {
        accion: entrada.accion,
        ...(entrada.entidad !== undefined ? { entidad: entrada.entidad } : {}),
        ...(entrada.entidadId !== undefined ? { entidadId: entrada.entidadId } : {}),
        ...(entrada.antes !== undefined
          ? { antes: ocultarSecretos(entrada.antes) as Prisma.InputJsonValue }
          : {}),
        ...(entrada.despues !== undefined
          ? { despues: ocultarSecretos(entrada.despues) as Prisma.InputJsonValue }
          : {}),
        ...(actor
          ? {
              actorId: actor.usuarioId,
              nombreActor: actor.nombreCompleto,
              rolActor: actor.claveRol,
              ...(actor.ip !== undefined ? { ip: actor.ip } : {}),
            }
          : {}),
      },
    });
  }

  /** Recorre la cadena de hashes completa para detectar manipulaciones directas en la base. */
  async verificarCadena(): Promise<ResultadoVerificacionBitacora> {
    const filas = await this.prisma.$queryRaw<
      FilaVerificacion[]
    >`SELECT * FROM bitacora_verificar()`;
    const fila = filas[0];
    if (!fila) throw new Error('bitacora_verificar() no devolvió ninguna fila');
    return {
      valida: fila.valida,
      revisadas: Number(fila.revisadas),
      idRoto: fila.id_roto === null ? null : fila.id_roto.toString(),
    };
  }
}
