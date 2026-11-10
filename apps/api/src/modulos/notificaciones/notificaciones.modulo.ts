import { Global, Module } from '@nestjs/common';
import { BandejaSalidaServicio } from './bandeja-salida.servicio.js';
import { DespachoCorreoServicio } from './despacho-correo.servicio.js';
import { TOKEN_TRANSPORTE_CORREO, TransporteNoConfigurado } from './transporte-correo.js';

/**
 * Notificaciones por correo (bandeja de salida y despacho). El transporte real, que lee el SMTP
 * guardado por el Administrador, se enlaza en T-306; mientras tanto los mensajes esperan en la bandeja.
 */
@Global()
@Module({
  providers: [
    BandejaSalidaServicio,
    DespachoCorreoServicio,
    { provide: TOKEN_TRANSPORTE_CORREO, useClass: TransporteNoConfigurado },
  ],
  exports: [BandejaSalidaServicio],
})
export class NotificacionesModulo {}
