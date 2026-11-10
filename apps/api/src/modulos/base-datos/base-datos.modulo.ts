import { DynamicModule, Global, Module } from '@nestjs/common';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { ComprobacionBaseDatosServicio } from './comprobacion-base-datos.servicio.js';
import { PrismaServicio } from './prisma.servicio.js';

/** Conexión a PostgreSQL compartida por todos los módulos. Solo existe en modo normal. */
@Global()
@Module({})
export class BaseDatosModulo {
  static registrar(): DynamicModule {
    return {
      module: BaseDatosModulo,
      providers: [
        {
          provide: PrismaServicio,
          useFactory: (configuracion: ConfiguracionAplicacion) => {
            if (!configuracion.urlBaseDatos) {
              throw new Error('BaseDatosModulo requiere la URL de la base de datos');
            }
            return new PrismaServicio(configuracion.urlBaseDatos);
          },
          inject: [TOKEN_CONFIGURACION],
        },
        ComprobacionBaseDatosServicio,
      ],
      exports: [PrismaServicio],
    };
  }
}
