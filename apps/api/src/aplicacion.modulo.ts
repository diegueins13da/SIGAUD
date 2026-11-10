import { DynamicModule, Module, type Provider } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { FiltroExcepciones } from './comun/filtro-excepciones.js';
import { GuardiaPermisos } from './comun/permisos.js';
import { Reloj, RelojSistema } from './comun/reloj.js';
import type { ConfiguracionAplicacion } from './configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from './configuracion/token-configuracion.js';
import { BaseDatosModulo } from './modulos/base-datos/base-datos.modulo.js';
import { BitacoraModulo } from './modulos/bitacora/bitacora.modulo.js';
import { NotificacionesModulo } from './modulos/notificaciones/notificaciones.modulo.js';
import { TrabajosModulo } from './modulos/trabajos/trabajos.modulo.js';
import { SaludModulo } from './salud/salud.modulo.js';

@Module({})
export class AplicacionModulo {
  /**
   * Crea el módulo raíz con la configuración ya resuelta. En modo instalación (sin base de datos)
   * solo funcionan `/salud` y el asistente; el resto de los módulos se agrega en modo normal.
   */
  static registrar(configuracion: ConfiguracionAplicacion): DynamicModule {
    const proveedores: Provider[] = [
      { provide: TOKEN_CONFIGURACION, useValue: configuracion },
      { provide: Reloj, useClass: RelojSistema },
      { provide: APP_FILTER, useClass: FiltroExcepciones },
      { provide: APP_GUARD, useClass: GuardiaPermisos },
    ];
    const modulosConBaseDatos = configuracion.urlBaseDatos
      ? [BaseDatosModulo.registrar(), BitacoraModulo, TrabajosModulo, NotificacionesModulo]
      : [];
    return {
      module: AplicacionModulo,
      global: true,
      imports: [SaludModulo, ...modulosConBaseDatos],
      providers: proveedores,
      exports: [TOKEN_CONFIGURACION, Reloj],
    };
  }
}
