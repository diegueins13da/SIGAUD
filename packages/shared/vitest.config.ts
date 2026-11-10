import { defineConfig } from 'vitest/config';

// Las pruebas unitarias llevan el sufijo `.prueba.ts`.
export default defineConfig({ test: { include: ['src/**/*.prueba.ts'] } });
