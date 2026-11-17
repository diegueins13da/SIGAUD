import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@sigaud/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.prueba.{ts,tsx}'],
    setupFiles: ['./src/soporte-pruebas/configuracion.ts'],
    css: false,
    // Escribir con `userEvent` en una máquina cargada (o con todo el repositorio probándose a la vez) tarda más de 5 s.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
