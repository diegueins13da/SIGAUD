import { Module } from '@nestjs/common';
import {
  AdministracionSistemaControlador,
  AdministracionUsuariosControlador,
} from './administracion.controlador.js';
import { CargosModulo } from '../cargos/cargos.modulo.js';
import { ConfiguracionSistemaAdminServicio } from './configuracion-sistema-admin.servicio.js';
import { ReglasAlertaAdminServicio } from './reglas-alerta-admin.servicio.js';
import { SincronizacionDirectorioServicio } from './sincronizacion-directorio.servicio.js';
import { UsuariosAdminServicio } from './usuarios-admin.servicio.js';

/** Administración del sistema (T-306): usuarios, correo, almacenamiento, autenticación, reglas de alerta y estado. */
@Module({
  imports: [CargosModulo],
  controllers: [AdministracionUsuariosControlador, AdministracionSistemaControlador],
  providers: [
    UsuariosAdminServicio,
    ConfiguracionSistemaAdminServicio,
    ReglasAlertaAdminServicio,
    SincronizacionDirectorioServicio,
  ],
})
export class AdministracionModulo {}
