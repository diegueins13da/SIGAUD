import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** Pruebas de rendimiento (T-707): aparte de la suite normal porque tardan más de un minuto y miden tiempos. */
export default defineConfig({
  plugins: [
    swc.vite({
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  resolve: {
    alias: {
      '@sigaud/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['src/**/*.prueba-rendimiento.ts'],
    hookTimeout: 600_000,
    testTimeout: 300_000,
    // Una sola prueba a la vez: dos medirían la competencia entre ellas y no la aplicación.
    maxWorkers: 1,
    fileParallelism: false,
  },
});
