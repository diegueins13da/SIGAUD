import { Injectable } from '@nestjs/common';
import { esquemaConfiguracionAutenticacion, type ConfiguracionAutenticacion } from '@sigaud/shared';
import { Reloj } from '../../comun/reloj.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/** Cuánto tiempo se reutiliza la configuración leída antes de volver a consultar la base de datos. */
const VIGENCIA_CACHE_SEGUNDOS = 30;
const CLAVE_CONFIGURACION = 'autenticacion';

/**
 * Lee la configuración de autenticación que guarda el Administrador (`configuracion_sistema`, clave
 * `autenticacion`). Se guarda en memoria unos segundos porque cada petición necesita el tiempo de
 * inactividad. Lo que falte toma el valor por defecto del esquema compartido.
 */
@Injectable()
export class ConfiguracionAutenticacionServicio {
  private cache: { valor: ConfiguracionAutenticacion; hasta: number } | undefined;

  constructor(
    private readonly prisma: PrismaServicio,
    private readonly reloj: Reloj,
  ) {}

  async obtener(): Promise<ConfiguracionAutenticacion> {
    const ahora = this.reloj.ahora().getTime();
    if (this.cache && this.cache.hasta > ahora) return this.cache.valor;

    const fila = await this.prisma.configuracionSistema.findUnique({
      where: { clave: CLAVE_CONFIGURACION },
    });
    const valor = esquemaConfiguracionAutenticacion.parse(fila?.valor ?? {});
    this.cache = { valor, hasta: ahora + VIGENCIA_CACHE_SEGUNDOS * 1000 };
    return valor;
  }

  /** Descarta la copia en memoria; la llama el módulo de administración al guardar cambios. */
  invalidar(): void {
    this.cache = undefined;
  }
}
