import { LoggerService } from '@nestjs/common';
import { pino, type Logger } from 'pino';

/** Campos que nunca deben aparecer en los registros (08 §3, 07 §3.10). */
const CAMPOS_OCULTOS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.contrasena',
  '*.secreto',
  '*.token',
];

/** Crea el registro estructurado (JSON) de la aplicación con los campos sensibles ocultos. */
export function crearRegistro(nivel: string): Logger {
  return pino({ level: nivel, redact: { paths: CAMPOS_OCULTOS, censor: '[oculto]' } });
}

/** Adaptador para que NestJS escriba sus mensajes internos en el registro de Pino. */
export class RegistroNest implements LoggerService {
  constructor(private readonly registro: Logger) {}

  log(mensaje: unknown, contexto?: string): void {
    this.registro.info({ contexto }, String(mensaje));
  }
  error(mensaje: unknown, traza?: string, contexto?: string): void {
    this.registro.error({ contexto, traza }, String(mensaje));
  }
  warn(mensaje: unknown, contexto?: string): void {
    this.registro.warn({ contexto }, String(mensaje));
  }
  debug(mensaje: unknown, contexto?: string): void {
    this.registro.debug({ contexto }, String(mensaje));
  }
  verbose(mensaje: unknown, contexto?: string): void {
    this.registro.trace({ contexto }, String(mensaje));
  }
}
