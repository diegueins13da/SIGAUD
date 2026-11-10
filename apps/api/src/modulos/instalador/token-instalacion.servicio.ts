import { randomInt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';

export const NOMBRE_ARCHIVO_TOKEN = 'instalacion.token';
export const NOMBRE_ARCHIVO_BLOQUEO = 'instalacion.bloqueo';

/** Sin caracteres ambiguos (0/O, 1/I/L) para que se pueda dictar y copiar sin errores. */
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GRUPOS = 4;
const LONGITUD_GRUPO = 4;

function normalizar(token: string): string {
  return token.toUpperCase().replaceAll(/[^A-Z0-9]/g, '');
}

export function generarToken(): string {
  const grupos: string[] = [];
  for (let g = 0; g < GRUPOS; g++) {
    let grupo = '';
    for (let i = 0; i < LONGITUD_GRUPO; i++) grupo += ALFABETO.charAt(randomInt(ALFABETO.length));
    grupos.push(grupo);
  }
  return grupos.join('-');
}

/**
 * Token de instalación (10 §3.2, 08 §8). Se genera al iniciar el servicio en modo instalación, se
 * guarda en `instalacion.token` (permiso solo del propietario) y se muestra en el registro. Sin él
 * nadie puede usar el asistente, aunque llegue a la dirección: no depende de la IP de origen.
 */
@Injectable()
export class TokenInstalacionServicio implements OnApplicationBootstrap {
  private readonly registro = new Logger(TokenInstalacionServicio.name);
  private token: string | undefined;

  constructor(
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  private ruta(nombre: string): string {
    return path.join(this.configuracion.directorioDatos, nombre);
  }

  get rutaArchivoToken(): string {
    return this.ruta(NOMBRE_ARCHIVO_TOKEN);
  }

  /** `true` si la instalación ya se completó y el asistente está desactivado. */
  estaBloqueado(): boolean {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- la ruta sale de la configuración del servicio
    return existsSync(this.ruta(NOMBRE_ARCHIVO_BLOQUEO));
  }

  onApplicationBootstrap(): void {
    if (this.configuracion.modo !== 'instalacion' || this.estaBloqueado()) return;
    /* eslint-disable security/detect-non-literal-fs-filename -- la ruta sale de la configuración del servicio */
    mkdirSync(this.configuracion.directorioDatos, { recursive: true });
    const existente = existsSync(this.rutaArchivoToken)
      ? readFileSync(this.rutaArchivoToken, 'utf-8').trim()
      : '';
    this.token = existente !== '' ? existente : generarToken();
    if (existente === '') writeFileSync(this.rutaArchivoToken, `${this.token}\n`, { mode: 0o600 });
    /* eslint-enable security/detect-non-literal-fs-filename */
    this.registro.warn(
      `Asistente de instalación activo. Token de instalación: ${this.token} (también está en ${this.rutaArchivoToken})`,
    );
  }

  /** Comparación en tiempo constante; ignora mayúsculas y guiones. */
  verificar(recibido: string | undefined): boolean {
    if (this.token === undefined || recibido === undefined) return false;
    const esperado = Buffer.from(normalizar(this.token));
    const candidato = Buffer.from(normalizar(recibido));
    return esperado.length === candidato.length && timingSafeEqual(esperado, candidato);
  }
}
