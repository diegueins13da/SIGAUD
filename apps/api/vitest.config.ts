import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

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
  // Pruebas unitarias (.prueba.ts) y de integración con base de datos real (.prueba-integracion.ts).
  test: {
    include: ['src/**/*.prueba.ts', 'src/**/*.prueba-integracion.ts'],
    // Cada suite de integración crea su base y aplica las migraciones; con varias en paralelo tarda más.
    hookTimeout: 120_000,
    testTimeout: 60_000,
    // Cada suite de integración abre su propia base y su grupo de conexiones: sin un tope, con decenas de
    // suites la PostgreSQL de desarrollo (100 conexiones) se queda sin cupo ("too many clients").
    maxWorkers: 6,
  },
});
