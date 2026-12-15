import { Global, Module } from '@nestjs/common';
import { AlertasServicio } from './alertas.servicio.js';
import { AvisosServicio } from './avisos.servicio.js';
import { NotificacionesAppControlador } from './notificaciones-app.controlador.js';
import { NotificacionesAppServicio } from './notificaciones-app.servicio.js';
import { BandejaSalidaServicio } from './bandeja-salida.servicio.js';
import { DestinatariosServicio } from './destinatarios.servicio.js';
import { DespachoCorreoServicio } from './despacho-correo.servicio.js';
import { ConfiguracionCorreoServicio } from './configuracion-correo.servicio.js';
import { ComprobacionCorreoServicio } from './comprobacion-correo.servicio.js';
import { TOKEN_TRANSPORTE_CORREO, TransporteConfigurado } from './transporte-correo.js';

/**
 * Notificaciones por correo (bandeja de salida y despacho). El transporte lee el SMTP que guarda el
 * Administrador (T-306); mientras no haya uno, los mensajes esperan en la bandeja.
 */
@Global()
@Module({
  controllers: [NotificacionesAppControlador],
  providers: [
    NotificacionesAppServicio,
    BandejaSalidaServicio,
    DestinatariosServicio,
    AvisosServicio,
    AlertasServicio,
    DespachoCorreoServicio,
    ConfiguracionCorreoServicio,
    ComprobacionCorreoServicio,
    {
      provide: TOKEN_TRANSPORTE_CORREO,
      useFactory: (configuracion: ConfiguracionCorreoServicio) =>
        new TransporteConfigurado(() => configuracion.obtener()),
      inject: [ConfiguracionCorreoServicio],
    },
  ],
  exports: [
    BandejaSalidaServicio,
    DestinatariosServicio,
    AvisosServicio,
    AlertasServicio,
    NotificacionesAppServicio,
    ConfiguracionCorreoServicio,
  ],
})
export class NotificacionesModulo {}
