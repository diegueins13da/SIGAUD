import { Inject, Injectable, Optional } from '@nestjs/common';
import type { ResultadoComprobacionSalud, RespuestaSalud } from '@sigaud/shared';
import type { ConfiguracionAplicacion } from '../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../configuracion/token-configuracion.js';
import { VERSION_APLICACION } from '../version.js';

/** Identificador con el que cada módulo registra sus comprobaciones de salud. */
export const TOKEN_COMPROBACIONES_SALUD = Symbol('TOKEN_COMPROBACIONES_SALUD');

/** Una comprobación individual (base de datos, cola, NAS, correo…) que aporta un módulo. */
export interface ComprobacionSalud {
  readonly nombre: string;
  ejecutar(): Promise<ResultadoComprobacionSalud>;
}

@Injectable()
export class SaludServicio {
  constructor(
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
    @Optional()
    @Inject(TOKEN_COMPROBACIONES_SALUD)
    private readonly comprobaciones: ComprobacionSalud[] = [],
  ) {}

  /** Ejecuta todas las comprobaciones; una que falle se informa como caída, sin interrumpir las demás. */
  async consultar(): Promise<RespuestaSalud> {
    const resultados = await Promise.all(
      this.comprobaciones.map(
        async (comprobacion): Promise<[string, ResultadoComprobacionSalud]> => {
          try {
            return [comprobacion.nombre, await comprobacion.ejecutar()];
          } catch (error) {
            return [
              comprobacion.nombre,
              { estado: 'caido', detalle: error instanceof Error ? error.message : 'error' },
            ];
          }
        },
      ),
    );
    const comprobaciones = Object.fromEntries(resultados);
    const hayCaidas = Object.values(comprobaciones).some(
      (resultado) => resultado.estado === 'caido',
    );
    return {
      estado: hayCaidas ? 'degradado' : 'ok',
      version: VERSION_APLICACION,
      modo: this.configuracion.modo,
      comprobaciones,
    };
  }
}
