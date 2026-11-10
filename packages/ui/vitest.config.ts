import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.prueba.{ts,tsx}'],
    setupFiles: ['./src/soporte-pruebas/configuracion.ts'],
    css: false,
  },
});
