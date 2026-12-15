import { Injectable, OnModuleInit } from '@nestjs/common';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { SaludServicio } from '../../salud/salud.servicio.js';
import { AlmacenamientoServicio } from './almacenamiento.servicio.js';

/**
 * Aporta a `/salud` el estado del NAS: si está configurado y si su carpeta raíz se puede leer y escribir (10 §8).
 * `/salud` no pide sesión, así que el detalle no revela la ruta del servidor (SEC-07).
 */
@Injectable()
export class ComprobacionNasServicio implements OnModuleInit {
  constructor(
    private readonly almacenamiento: AlmacenamientoServicio,
    private readonly salud: SaludServicio,
  ) {}

  onModuleInit(): void {
    this.salud.registrar({
      nombre: 'nas',
      ejecutar: async () => {
        const configuracion = await this.almacenamiento.configuracionOpcional();
        if (!configuracion) return { estado: 'no_configurado' };
        try {
          await access(configuracion.raiz, constants.R_OK | constants.W_OK);
          return { estado: 'activo' };
        } catch {
          return { estado: 'caido', detalle: 'La carpeta del NAS no se puede leer ni escribir' };
        }
      },
    });
  }
}
