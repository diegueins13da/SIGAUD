import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Actor } from '../../comun/actor.js';

/** Un renglón del historial del PAAR (RF-19): qué cambió, de qué a qué y por qué. */
export interface EntradaHistorialPlan {
  /** Acción en la forma `objeto.accion`, por ejemplo `plan.aprobado` o `unidad.modificada`. */
  readonly accion: string;
  /** Lo que cambió, en palabras de la interfaz: «Estado», «Unidad U1 · impacto». */
  readonly objeto: string;
  readonly antes?: string | null;
  readonly despues?: string | null;
  readonly motivo?: string | null;
  /** `true` mientras el plan era un borrador: se muestra aparte del historial formal. */
  readonly faseBorrador: boolean;
}

/** Texto de un valor para el historial: vacío = «—», listas con separadores legibles. */
export function textoHistorial(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  if (Array.isArray(valor)) {
    return valor.length === 0 ? '—' : valor.map((elemento) => textoHistorial(elemento)).join(' · ');
  }
  if (typeof valor === 'object') return JSON.stringify(valor);
  if (typeof valor === 'boolean') return valor ? 'sí' : 'no';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number' || typeof valor === 'bigint') return valor.toString();
  return '—';
}

/**
 * Historial propio del plan (`historial_cambios_plan`): solo inserción, el trigger de la base impide
 * modificarlo o borrarlo (08 §7). Se escribe en la misma transacción que el cambio, junto con la
 * bitácora general (AGENTS regla 2).
 */
@Injectable()
export class HistorialPlanServicio {
  async registrar(
    tx: Prisma.TransactionClient,
    actor: Actor,
    planId: string,
    entradas: readonly EntradaHistorialPlan[],
  ): Promise<void> {
    if (entradas.length === 0) return;
    await tx.cambioPlan.createMany({
      data: entradas.map((entrada) => ({
        planId,
        actorId: actor.usuarioId,
        nombreActor: actor.nombreCompleto,
        rolActor: actor.claveRol,
        accion: entrada.accion,
        objeto: entrada.objeto,
        antes: entrada.antes ?? null,
        despues: entrada.despues ?? null,
        motivo: entrada.motivo ?? null,
        faseBorrador: entrada.faseBorrador,
      })),
    });
  }
}
