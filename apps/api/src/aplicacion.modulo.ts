import { DynamicModule, Module, type Provider } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { FiltroExcepciones } from './comun/filtro-excepciones.js';
import { LimitadorPeticiones } from './comun/limitador-peticiones.js';
import { GuardiaPermisos } from './comun/permisos.js';
import { GuardiaCsrf, GuardiaLimitePeticiones } from './comun/proteccion-web.js';
import { Reloj, RelojSistema } from './comun/reloj.js';
import type { ConfiguracionAplicacion } from './configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from './configuracion/token-configuracion.js';
import { BaseDatosModulo } from './modulos/base-datos/base-datos.modulo.js';
import { AdministracionModulo } from './modulos/administracion/administracion.modulo.js';
import { AlcanceModulo } from './modulos/alcance/alcance.modulo.js';
import { ArchivosModulo } from './modulos/archivos/archivos.modulo.js';
import { BandejaModulo } from './modulos/bandeja/bandeja.modulo.js';
import { AutenticacionModulo } from './modulos/autenticacion/autenticacion.modulo.js';
import { CargosModulo } from './modulos/cargos/cargos.modulo.js';
import { ConfiguracionModulo } from './modulos/configuracion/configuracion.modulo.js';
import { BitacoraModulo } from './modulos/bitacora/bitacora.modulo.js';
import { HallazgosModulo } from './modulos/hallazgos/hallazgos.modulo.js';
import { InformesModulo } from './modulos/informes/informes.modulo.js';
import { InstaladorModulo } from './modulos/instalador/instalador.modulo.js';
import { NotificacionesModulo } from './modulos/notificaciones/notificaciones.modulo.js';
import { PlanesModulo } from './modulos/planes/planes.modulo.js';
import { ReportesModulo } from './modulos/reportes/reportes.modulo.js';
import { RespaldosModulo } from './modulos/respaldos/respaldos.modulo.js';
import { TrimestralModulo } from './modulos/trimestral/trimestral.modulo.js';
import { TableroModulo } from './modulos/tablero/tablero.modulo.js';
import { TrabajosModulo } from './modulos/trabajos/trabajos.modulo.js';
import { SaludModulo } from './salud/salud.modulo.js';

@Module({})
export class AplicacionModulo {
  /**
   * Crea el módulo raíz con la configuración ya resuelta. En modo instalación (sin base de datos)
   * solo funcionan `/salud` y el asistente; el resto de los módulos se agrega en modo normal.
   */
  static registrar(configuracion: ConfiguracionAplicacion, reloj?: Reloj): DynamicModule {
    const proveedores: Provider[] = [
      { provide: TOKEN_CONFIGURACION, useValue: configuracion },
      reloj ? { provide: Reloj, useValue: reloj } : { provide: Reloj, useClass: RelojSistema },
      LimitadorPeticiones,
      { provide: APP_FILTER, useClass: FiltroExcepciones },
      // El orden importa: primero el límite de peticiones, luego CSRF y por último los permisos.
      { provide: APP_GUARD, useClass: GuardiaLimitePeticiones },
      { provide: APP_GUARD, useClass: GuardiaCsrf },
      { provide: APP_GUARD, useClass: GuardiaPermisos },
    ];
    const modulosConBaseDatos = configuracion.urlBaseDatos
      ? [
          BaseDatosModulo.registrar(),
          BitacoraModulo,
          TrabajosModulo,
          BandejaModulo,
          TableroModulo,
          ReportesModulo,
          NotificacionesModulo,
          AutenticacionModulo,
          AlcanceModulo,
          ArchivosModulo,
          HallazgosModulo,
          InformesModulo,
          PlanesModulo,
          CargosModulo,
          AdministracionModulo,
          TrimestralModulo,
          RespaldosModulo,
          ConfiguracionModulo,
        ]
      : [];
    // Sin base de datos solo corre el asistente de instalación; al terminar el servicio se reinicia en modo normal.
    const modulosDeInstalacion = configuracion.modo === 'instalacion' ? [InstaladorModulo] : [];
    return {
      module: AplicacionModulo,
      global: true,
      imports: [SaludModulo, ...modulosDeInstalacion, ...modulosConBaseDatos],
      providers: proveedores,
      exports: [TOKEN_CONFIGURACION, Reloj, LimitadorPeticiones],
    };
  }
}
