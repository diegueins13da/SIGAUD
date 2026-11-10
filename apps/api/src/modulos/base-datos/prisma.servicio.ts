import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/** Cliente de base de datos o transacción en curso: los servicios aceptan cualquiera de los dos. */
export type ClienteBaseDatos = PrismaClient | Prisma.TransactionClient;

/**
 * Cliente de Prisma de la aplicación. Se crea con la URL de la configuración (no con una variable
 * global) para que las pruebas puedan apuntar a una base temporal.
 */
export class PrismaServicio extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(urlBaseDatos: string) {
    super({ datasources: { db: { url: urlBaseDatos } } });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
