import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ConsultaCambiosPlan, RespuestaCambioPlan } from '@sigaud/shared';
import type { Actor } from '../../comun/actor.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';
import { PlanesRepositorio } from './planes.repositorio.js';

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
  /** Solicitud de cambio (F-03) de la que nace este renglón. */
  readonly solicitudCambioId?: string | null;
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
 * Celda de un CSV. Las comillas se duplican y, si el texto empieza como una fórmula (`=`, `+`, `-`, `@`),
 * se le antepone un apóstrofo para que Excel no lo ejecute (inyección de fórmulas).
 */
function celdaCsv(valor: string | null): string {
  const texto = valor ?? '';
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replaceAll('"', '""')}"`;
}

const MARCA_UTF8 = String.fromCodePoint(0xfeff);

/** El historial como CSV con BOM, para que Excel lo abra con tildes (RF-19: exportable). */
export function historialACsv(filas: readonly RespuestaCambioPlan[]): string {
  const encabezado = [
    'Fecha',
    'Persona',
    'Rol',
    'Acción',
    'Objeto',
    'Antes',
    'Después',
    'Motivo',
    'Fase',
  ];
  const lineas = filas.map((fila) =>
    [
      fila.ocurridoEn,
      fila.nombreActor,
      fila.rolActor,
      fila.accion,
      fila.objeto,
      fila.antes,
      fila.despues,
      fila.motivo,
      fila.faseBorrador ? 'Borrador' : 'Formal',
    ]
      .map(celdaCsv)
      .join(','),
  );
  return `${MARCA_UTF8}${[encabezado.map(celdaCsv).join(','), ...lineas].join('\r\n')}\r\n`;
}

/**
 * Historial propio del plan (`historial_cambios_plan`): solo inserción, el trigger de la base impide
 * modificarlo o borrarlo (08 §7). Se escribe en la misma transacción que el cambio, junto con la
 * bitácora general (AGENTS regla 2), y se lee del más reciente al más antiguo.
 */
@Injectable()
export class HistorialPlanServicio {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly planes: PlanesRepositorio,
  ) {}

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
        solicitudCambioId: entrada.solicitudCambioId ?? null,
      })),
    });
  }

  /**
   * Lee el historial del plan con el alcance de quien consulta (Gerencia y el órgano ven solo los planes
   * aprobados, Q-11). Orden: lo más reciente primero y, dentro de una misma operación (que comparte la
   * hora de la transacción), el orden en que se escribió.
   */
  async listar(
    actor: Actor,
    anio: number,
    consulta: Pick<ConsultaCambiosPlan, 'fase' | 'pagina' | 'tamanoPagina'>,
    todas = false,
  ): Promise<{ filas: RespuestaCambioPlan[]; total: number }> {
    const plan = await this.planes.obtenerPorAnio(actor, anio);
    const donde: Prisma.CambioPlanWhereInput = {
      planId: plan.id,
      ...(consulta.fase === undefined ? {} : { faseBorrador: consulta.fase === 'borrador' }),
    };
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.cambioPlan.count({ where: donde }),
      this.prisma.cambioPlan.findMany({
        where: donde,
        orderBy: [{ ocurridoEn: 'desc' }, { secuencia: 'asc' }],
        ...(todas
          ? {}
          : { skip: (consulta.pagina - 1) * consulta.tamanoPagina, take: consulta.tamanoPagina }),
      }),
    ]);
    return {
      total,
      filas: filas.map((fila) => ({
        id: fila.id,
        ocurridoEn: fila.ocurridoEn.toISOString(),
        nombreActor: fila.nombreActor,
        rolActor: fila.rolActor,
        accion: fila.accion,
        objeto: fila.objeto,
        antes: fila.antes,
        despues: fila.despues,
        motivo: fila.motivo,
        faseBorrador: fila.faseBorrador,
        solicitudCambioId: fila.solicitudCambioId,
      })),
    };
  }
}
