import { Module } from '@nestjs/common';
import { ContrasenasServicio } from '../autenticacion/contrasenas.servicio.js';
import { ControlReinicio } from './control-reinicio.js';
import { EstadoInstalacion } from './estado-instalacion.js';
import { GuardiaTokenInstalacion } from './guardia-token-instalacion.js';
import { InstaladorControlador } from './instalador.controlador.js';
import { InstaladorServicio } from './instalador.servicio.js';
import { TokenInstalacionServicio } from './token-instalacion.servicio.js';

/** Asistente de instalación (T-201). Solo se carga cuando el servicio inicia sin base de datos. */
@Module({
  controllers: [InstaladorControlador],
  providers: [
    InstaladorServicio,
    EstadoInstalacion,
    TokenInstalacionServicio,
    GuardiaTokenInstalacion,
    ContrasenasServicio,
    ControlReinicio,
  ],
  exports: [ControlReinicio],
})
export class InstaladorModulo {}
