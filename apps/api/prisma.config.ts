import { defineConfig } from 'prisma/config';

// Configuración de Prisma: ubicación del esquema y de las migraciones.
export default defineConfig({
  schema: 'src/prisma/schema.prisma',
  migrations: { path: 'src/prisma/migraciones' },
});
