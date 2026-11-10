import { Injectable, OnModuleInit } from '@nestjs/common';
import { SaludServicio } from '../../salud/salud.servicio.js';
import { PrismaServicio } from './prisma.servicio.js';

/** Aporta a `/salud` la comprobación de que la base de datos responde (10 §8). */
@Injectable()
export class ComprobacionBaseDatosServicio implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaServicio,
    private readonly salud: SaludServicio,
  ) {}

  onModuleInit(): void {
    this.salud.registrar({
      nombre: 'base_datos',
      ejecutar: async () => {
        await this.prisma.$queryRaw`SELECT 1`;
        return { estado: 'activo' };
      },
    });
  }
}
