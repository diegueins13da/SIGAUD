import { Inject, Injectable } from '@nestjs/common';
import type { ResultadoComprobacionSalud, RespuestaSalud } from '@sigaud/shared';
import type { ConfiguracionAplicacion } from '../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../configuracion/token-configuracion.js';
import { VERSION_APLICACION } from '../version.js';

/** Una comprobación individual (base de datos, cola, NAS, correo…) que aporta un módulo. */
export interface ComprobacionSalud {
  readonly nombre: string;
  ejecutar(): Promise<ResultadoComprobacionSalud>;
}

@Injectable()
export class SaludServicio {
  private readonly comprobaciones = new Map<string, ComprobacionSalud>();

  constructor(
    @Inject(TOKEN_CONFIGURACION) private readonly configuracion: ConfiguracionAplicacion,
  ) {}

  /** Cada módulo registra sus comprobaciones al iniciar; una con el mismo nombre reemplaza a la anterior. */
  registrar(comprobacion: ComprobacionSalud): void {
    this.comprobaciones.set(comprobacion.nombre, comprobacion);
  }

  /** Ejecuta todas las comprobaciones; una que falle se informa como caída, sin interrumpir las demás. */
  async consultar(): Promise<RespuestaSalud> {
    const resultados = await Promise.all(
      [...this.comprobaciones.values()].map(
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
