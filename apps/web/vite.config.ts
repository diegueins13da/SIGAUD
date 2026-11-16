import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API = 'http://127.0.0.1:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // En desarrollo el navegador habla solo con Vite y este reenvía a la API (misma dirección, sin CORS).
    proxy: {
      '/api': API,
      '/salud': API,
      // `/instalacion` solo es la API cuando tiene una subruta; la pantalla del asistente es de la interfaz.
      '^/instalacion/.+': API,
    },
  },
  // `hidden` genera los mapas sin enlazarlos desde el código: no se anuncian a quien abre las herramientas del navegador.
  build: { outDir: 'dist', sourcemap: 'hidden' },
});
