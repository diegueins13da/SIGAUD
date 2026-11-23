import { Global, Module, type OnModuleInit } from '@nestjs/common';
import { CifradoServicio } from '../../comun/cifrado.js';
import type { ConfiguracionAplicacion } from '../../configuracion/configuracion.js';
import { TOKEN_CONFIGURACION } from '../../configuracion/token-configuracion.js';
import { TrabajosServicio } from '../trabajos/trabajos.servicio.js';
import { AutenticacionControlador } from './autenticacion.controlador.js';
import { AutenticacionServicio } from './autenticacion.servicio.js';
import { ConfiguracionAutenticacionServicio } from './configuracion-autenticacion.servicio.js';
import { ContrasenasServicio } from './contrasenas.servicio.js';
import { DobleFactorServicio } from './doble-factor.servicio.js';
import { EntraServicio, TOKEN_FETCH_ENTRA, type FuncionFetch } from './entra.servicio.js';
import { ClienteLdapReal, LdapServicio, TOKEN_CLIENTE_LDAP } from './ldap.servicio.js';
import { SecretosAutenticacionServicio } from './secretos-autenticacion.servicio.js';
import { RecuperacionContrasenaServicio } from './recuperacion-contrasena.servicio.js';
import { SesionesServicio } from './sesiones.servicio.js';

export const NOMBRE_TRABAJO_LIMPIEZA_SESIONES = 'sesiones.limpiar';

/** Ingreso, sesiones, doble factor y recuperación de contraseña (T-202 a T-204). */
@Global()
@Module({
  controllers: [AutenticacionControlador],
  providers: [
    {
      provide: CifradoServicio,
      useFactory: (configuracion: ConfiguracionAplicacion) => {
        if (!configuracion.claveMaestra) {
          throw new Error(
            'Falta la clave maestra (SIGAUD_CLAVE_MAESTRA o "claveMaestra" en sigaud.configuracion.json)',
          );
        }
        return new CifradoServicio(configuracion.claveMaestra);
      },
      inject: [TOKEN_CONFIGURACION],
    },
    ConfiguracionAutenticacionServicio,
    SecretosAutenticacionServicio,
    { provide: TOKEN_CLIENTE_LDAP, useFactory: () => new ClienteLdapReal() },
    {
      provide: TOKEN_FETCH_ENTRA,
      useFactory: (): FuncionFetch => (entrada, init) => fetch(entrada, init),
    },
    LdapServicio,
    EntraServicio,
    ContrasenasServicio,
    SesionesServicio,
    DobleFactorServicio,
    AutenticacionServicio,
    RecuperacionContrasenaServicio,
  ],
  exports: [
    CifradoServicio,
    SesionesServicio,
    ConfiguracionAutenticacionServicio,
    SecretosAutenticacionServicio,
    LdapServicio,
    EntraServicio,
    ContrasenasServicio,
    DobleFactorServicio,
  ],
})
export class AutenticacionModulo implements OnModuleInit {
  constructor(
    private readonly trabajos: TrabajosServicio,
    private readonly sesiones: SesionesServicio,
  ) {}

  onModuleInit(): void {
    // Cada noche se eliminan las sesiones vencidas (las que nadie volvió a usar).
    this.trabajos.registrar({
      nombre: NOMBRE_TRABAJO_LIMPIEZA_SESIONES,
      cron: '30 3 * * *',
      manejador: async () => {
        await this.sesiones.limpiarVencidas();
      },
    });
  }
}
