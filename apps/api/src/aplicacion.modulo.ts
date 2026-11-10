import { DynamicModule, Module } from '@nestjs/common';
import type { ConfiguracionAplicacion } from './configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from './configuracion/token-configuracion.js';
import { SaludModulo } from './salud/salud.modulo.js';

@Module({})
export class AplicacionModulo {
  /** Crea el módulo raíz con la configuración ya resuelta, disponible para todos los módulos. */
  static registrar(configuracion: ConfiguracionAplicacion): DynamicModule {
    return {
      module: AplicacionModulo,
      global: true,
      imports: [SaludModulo],
      providers: [{ provide: TOKEN_CONFIGURACION, useValue: configuracion }],
      exports: [TOKEN_CONFIGURACION],
    };
  }
}
