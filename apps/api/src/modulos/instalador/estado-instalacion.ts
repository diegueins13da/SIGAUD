import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { Injectable } from '@nestjs/common';
import type { EntradaOpcionalInstalacion, EventoProgreso } from '@sigaud/shared';

export type ClavePasoCompleto = 'base_datos' | 'organizacion' | 'administrador' | 'jefatura';

export interface BaseDatosPreparada {
  /** Conexión del rol de aplicación (o la cuenta indicada si no se crearon roles). */
  readonly urlAplicacion: string;
  /** Conexión del rol propietario, para las actualizaciones; solo si se crearon los roles. */
  readonly urlPropietario: string | undefined;
}

/**
 * Estado del asistente. Vive solo en la memoria del proceso: si el servicio se reinicia a mitad de la
 * instalación, la persona repite los pasos (todos son repetibles) y nada queda a medias. Los secretos
 * generados, como la clave maestra, no se escriben en disco hasta el último paso.
 */
@Injectable()
export class EstadoInstalacion {
  /** Clave con la que se cifrarán los secretos guardados; se escribe en la configuración al finalizar. */
  readonly claveMaestra = randomBytes(32);
  readonly pasosCompletos = new Set<ClavePasoCompleto>();
  baseDatos: BaseDatosPreparada | undefined;
  zonaHoraria = 'America/Guayaquil';
  administradorId: string | undefined;
  jefaturaId: string | undefined;
  opcional: EntradaOpcionalInstalacion | undefined;
  /** `true` mientras se aplican las migraciones; evita lanzar dos instalaciones a la vez. */
  aplicando = false;
  ultimoProgreso: EventoProgreso | undefined;
  private readonly emisor = new EventEmitter();

  publicarProgreso(evento: EventoProgreso): void {
    this.ultimoProgreso = evento;
    this.emisor.emit('progreso', evento);
  }

  /** Suscribe a los eventos de progreso; devuelve la función para cancelar la suscripción. */
  suscribirProgreso(receptor: (evento: EventoProgreso) => void): () => void {
    this.emisor.on('progreso', receptor);
    return () => {
      this.emisor.off('progreso', receptor);
    };
  }
}
