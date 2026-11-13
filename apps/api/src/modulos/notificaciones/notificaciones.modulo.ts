import { Global, Module } from '@nestjs/common';
import { AlertasServicio } from './alertas.servicio.js';
import { AvisosServicio } from './avisos.servicio.js';
import { NotificacionesAppControlador } from './notificaciones-app.controlador.js';
import { NotificacionesAppServicio } from './notificaciones-app.servicio.js';
import { BandejaSalidaServicio } from './bandeja-salida.servicio.js';
import { DestinatariosServicio } from './destinatarios.servicio.js';
import { DespachoCorreoServicio } from './despacho-correo.servicio.js';
import { TOKEN_TRANSPORTE_CORREO, TransporteNoConfigurado } from './transporte-correo.js';

/**
 * Notificaciones por correo (bandeja de salida y despacho). El transporte real, que lee el SMTP
 * guardado por el Administrador, se enlaza en T-306; mientras tanto los mensajes esperan en la bandeja.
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
    { provide: TOKEN_TRANSPORTE_CORREO, useClass: TransporteNoConfigurado },
  ],
  exports: [
    BandejaSalidaServicio,
    DestinatariosServicio,
    AvisosServicio,
    AlertasServicio,
    NotificacionesAppServicio,
  ],
})
export class NotificacionesModulo {}
