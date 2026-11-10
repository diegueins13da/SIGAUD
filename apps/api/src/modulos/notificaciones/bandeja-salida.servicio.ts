import { Injectable } from '@nestjs/common';
import { PrismaServicio, type ClienteBaseDatos } from '../base-datos/prisma.servicio.js';
import type { MensajeParaEnviar } from './transporte-correo.js';

/** Intentos fallidos antes de dar un mensaje por fallido (03 §6: "5 intentos"). */
export const MAXIMO_INTENTOS = 5;
/** Espera tras el primer fallo; se duplica en cada intento (reintentos exponenciales). */
export const ESPERA_BASE_SEGUNDOS = 30;
/**
 * Tiempo que un despachador "alquila" un mensaje mientras lo envía. Si el proceso muere a mitad
 * del envío, el mensaje vuelve a estar disponible cuando vence el alquiler.
 */
export const DURACION_ALQUILER_SEGUNDOS = 300;

export interface MensajeParaEncolar {
  readonly destinatarios: readonly string[];
  readonly conCopia?: readonly string[];
  readonly asunto: string;
  readonly html: string;
  /**
   * Clave que evita repetir el mismo mensaje, por ejemplo la alerta del mismo día para el mismo
   * hallazgo (ADR-007). Si ya existe un mensaje con esta clave, no se encola otro.
   */
  readonly claveDeduplicacion?: string;
}

interface FilaMensajeReclamado {
  id: string;
  destinatarios: string[];
  con_copia: string[];
  asunto: string;
  html: string;
}

/** Segundos de espera antes del siguiente intento, según cuántos intentos fallidos lleva el mensaje. */
export function calcularEsperaReintentoSegundos(intentosFallidos: number): number {
  return ESPERA_BASE_SEGUNDOS * 2 ** (intentosFallidos - 1);
}

/**
 * Bandeja de salida de correo (patrón *outbox*, ADR-007). Los casos de uso encolan los mensajes
 * dentro de su misma transacción; el trabajo `correo.despachar` los envía con reintentos. Así no
 * se pierden correos si el SMTP falla y no se duplican las alertas.
 */
@Injectable()
export class BandejaSalidaServicio {
  constructor(private readonly prisma: PrismaServicio) {}

  /**
   * Encola un mensaje. Pase el cliente de la transacción para que el mensaje se confirme o se
   * deshaga junto con el cambio de datos. Devuelve `false` si la clave de deduplicación ya existía.
   */
  async encolar(
    mensaje: MensajeParaEncolar,
    cliente: ClienteBaseDatos = this.prisma,
  ): Promise<boolean> {
    // `skipDuplicates` usa ON CONFLICT DO NOTHING: un duplicado no aborta la transacción en curso.
    const { count } = await cliente.mensajeSalida.createMany({
      data: [
        {
          destinatarios: [...mensaje.destinatarios],
          conCopia: [...(mensaje.conCopia ?? [])],
          asunto: mensaje.asunto,
          html: mensaje.html,
          ...(mensaje.claveDeduplicacion !== undefined
            ? { claveDeduplicacion: mensaje.claveDeduplicacion }
            : {}),
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  /**
   * Toma hasta `limite` mensajes pendientes cuyo momento de envío ya llegó y los alquila, en una
   * sola sentencia. `FOR UPDATE SKIP LOCKED` hace que dos despachadores nunca tomen el mismo mensaje.
   */
  async reclamarLote(limite: number, ahora: Date): Promise<MensajeParaEnviar[]> {
    const finAlquiler = new Date(ahora.getTime() + DURACION_ALQUILER_SEGUNDOS * 1000);
    const filas = await this.prisma.$queryRaw<FilaMensajeReclamado[]>`
      UPDATE mensajes_salida SET proximo_intento_en = ${finAlquiler}
      WHERE id IN (
        SELECT id FROM mensajes_salida
        WHERE estado = 'pendiente' AND (proximo_intento_en IS NULL OR proximo_intento_en <= ${ahora})
        ORDER BY creado_en
        LIMIT ${limite}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, destinatarios, con_copia, asunto, html`;
    return filas.map((fila) => ({
      id: fila.id,
      destinatarios: fila.destinatarios,
      conCopia: fila.con_copia,
      asunto: fila.asunto,
      html: fila.html,
    }));
  }

  async marcarEnviado(id: string, ahora: Date): Promise<void> {
    await this.prisma.mensajeSalida.update({
      where: { id },
      data: { estado: 'enviado', enviadoEn: ahora, proximoIntentoEn: null, ultimoError: null },
    });
  }

  /**
   * Registra un envío fallido: suma un intento y programa el siguiente con espera exponencial; al
   * llegar al máximo, el mensaje queda como `fallido`. Devuelve el estado resultante.
   */
  async registrarFallo(id: string, error: string, ahora: Date): Promise<'pendiente' | 'fallido'> {
    return this.prisma.$transaction(async (transaccion) => {
      const { intentos } = await transaccion.mensajeSalida.update({
        where: { id },
        data: { intentos: { increment: 1 }, ultimoError: error.slice(0, 1000) },
        select: { intentos: true },
      });
      if (intentos >= MAXIMO_INTENTOS) {
        await transaccion.mensajeSalida.update({
          where: { id },
          data: { estado: 'fallido', proximoIntentoEn: null },
        });
        return 'fallido';
      }
      const siguiente = new Date(
        ahora.getTime() + calcularEsperaReintentoSegundos(intentos) * 1000,
      );
      await transaccion.mensajeSalida.update({
        where: { id },
        data: { proximoIntentoEn: siguiente },
      });
      return 'pendiente';
    });
  }

  /** Devuelve un mensaje a la bandeja sin gastar intentos (por ejemplo, si no hay SMTP configurado). */
  async liberarSinIntento(ids: readonly string[], ahora: Date, esperaSegundos = 60): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.mensajeSalida.updateMany({
      where: { id: { in: [...ids] } },
      data: { proximoIntentoEn: new Date(ahora.getTime() + esperaSegundos * 1000) },
    });
  }

  /** Cantidad de mensajes en cada estado, para la pantalla "Sistema" del Administrador (10 §8). */
  async contarPorEstado(): Promise<Record<'pendiente' | 'enviado' | 'fallido', number>> {
    const grupos = await this.prisma.mensajeSalida.groupBy({
      by: ['estado'],
      _count: { _all: true },
    });
    const conteo = { pendiente: 0, enviado: 0, fallido: 0 };
    for (const grupo of grupos) {
      if (
        grupo.estado === 'pendiente' ||
        grupo.estado === 'enviado' ||
        grupo.estado === 'fallido'
      ) {
        conteo[grupo.estado] = grupo._count._all;
      }
    }
    return conteo;
  }
}
