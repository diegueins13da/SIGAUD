import { Injectable, OnModuleInit } from '@nestjs/common';
import { SaludServicio } from '../../salud/salud.servicio.js';
import { PrismaServicio } from '../base-datos/prisma.servicio.js';

/** Aporta a `/salud` la fecha del último correo enviado desde la bandeja de salida (10 §8). */
@Injectable()
export class ComprobacionCorreoServicio implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly salud: SaludServicio,
  ) {}

  onModuleInit(): void {
    this.salud.registrar({
      nombre: 'correo',
      ejecutar: async () => {
        const ultimo = await this.prisma.mensajeSalida.findFirst({
          where: { estado: 'enviado' },
          orderBy: { enviadoEn: 'desc' },
          select: { enviadoEn: true },
        });
        return {
          estado: 'activo',
          detalle: ultimo?.enviadoEn
            ? `Último correo enviado: ${ultimo.enviadoEn.toISOString()}`
            : 'Todavía no se ha enviado ningún correo',
        };
      },
    });
  }
}
