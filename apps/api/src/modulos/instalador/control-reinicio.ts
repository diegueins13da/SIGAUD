import { Injectable } from '@nestjs/common';

/**
 * Permite que el asistente pida el reinicio del servicio en modo normal al terminar. El arranque
 * (`principal.ts`) espera `solicitado`, cierra la aplicación y vuelve a leer la configuración, que
 * ahora sí trae la base de datos. No hace falta un supervisor externo ni reiniciar el servicio del
 * sistema operativo.
 */
@Injectable()
export class ControlReinicio {
  private resolver: (() => void) | undefined;
  readonly solicitado = new Promise<void>((resolver) => {
    this.resolver = resolver;
  });

  solicitar(): void {
    this.resolver?.();
  }
}
