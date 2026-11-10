import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Reloj } from '../../comun/reloj.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';
import { BandejaSalidaServicio } from './bandeja-salida.servicio.js';
import {
  ErrorSmtpNoConfigurado,
  TOKEN_TRANSPORTE_CORREO,
  type TransporteCorreo,
} from './transporte-correo.js';

export const NOMBRE_TRABAJO_DESPACHO = 'correo.despachar';
const TAMANO_LOTE = 20;
/** Cada cuántos segundos se solicita un despacho, además del cron de respaldo (cada minuto). */
const INTERVALO_SOLICITUD_SEGUNDOS = 10;

export interface ResumenDespacho {
  enviados: number;
  /** Mensajes que fallaron y quedaron programados para un nuevo intento. */
  reintentos: number;
  /** Mensajes que agotaron sus intentos. */
  fallidos: number;
  /** Verdadero si se detuvo porque no hay SMTP configurado. */
  sinSmtp: boolean;
}

function describirError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Envía los correos de la bandeja de salida (RF-71). El trabajo `correo.despachar` corre cada
 * pocos segundos y deja el registro de cada envío en `mensajes_salida`.
 */
@Injectable()
export class DespachoCorreoServicio implements OnModuleInit, OnModuleDestroy {
  private readonly registro = new Logger(DespachoCorreoServicio.name);
  private temporizador: NodeJS.Timeout | undefined;

  constructor(
    private readonly bandeja: BandejaSalidaServicio,
    @Inject(TOKEN_TRANSPORTE_CORREO) private readonly transporte: TransporteCorreo,
    private readonly reloj: Reloj,
    private readonly trabajos: TrabajosServicio,
  ) {}

  onModuleInit(): void {
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_DESPACHO,
      cron: '* * * * *',
      manejador: async () => {
        await this.despachar();
      },
    });
    // Con el temporizador el correo sale en segundos; el cron solo asegura que nunca quede detenido.
    this.temporizador = setInterval(() => {
      this.trabajos
        .encolar(NOMBRE_TRABAJO_DESPACHO, {}, { unicoPorSegundos: INTERVALO_SOLICITUD_SEGUNDOS })
        .catch((error: unknown) => {
          this.registro.warn(
            `No se pudo solicitar el despacho de correo: ${describirError(error)}`,
          );
        });
    }, INTERVALO_SOLICITUD_SEGUNDOS * 1000);
    this.temporizador.unref();
  }

  onModuleDestroy(): void {
    if (this.temporizador) clearInterval(this.temporizador);
  }

  /** Envía todos los mensajes pendientes cuyo momento de envío ya llegó. */
  async despachar(): Promise<ResumenDespacho> {
    const resumen: ResumenDespacho = { enviados: 0, reintentos: 0, fallidos: 0, sinSmtp: false };

    for (;;) {
      const lote = await this.bandeja.reclamarLote(TAMANO_LOTE, this.reloj.ahora());
      if (lote.length === 0) return resumen;

      for (const [posicion, mensaje] of lote.entries()) {
        try {
          await this.transporte.enviar(mensaje);
          await this.bandeja.marcarEnviado(mensaje.id, this.reloj.ahora());
          resumen.enviados += 1;
        } catch (error) {
          if (error instanceof ErrorSmtpNoConfigurado) {
            // Sin SMTP no se gastan intentos: este mensaje y el resto del lote vuelven a la bandeja.
            await this.bandeja.liberarSinIntento(
              lote.slice(posicion).map((pendiente) => pendiente.id),
              this.reloj.ahora(),
            );
            resumen.sinSmtp = true;
            return resumen;
          }
          const estado = await this.bandeja.registrarFallo(
            mensaje.id,
            describirError(error),
            this.reloj.ahora(),
          );
          if (estado === 'fallido') {
            resumen.fallidos += 1;
            this.registro.error(
              `El mensaje ${mensaje.id} agotó sus intentos: ${describirError(error)}`,
            );
          } else {
            resumen.reintentos += 1;
          }
        }
      }
    }
  }
}
