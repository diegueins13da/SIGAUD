import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

// El puerto del API de desarrollo sale de `SIGAUD_PUERTO` en apps/api/.env (local, sin git). Así no choca con
// una instalación de SIGAUD que ya use el 3000 en la misma máquina.
const env = loadEnv('development', fileURLToPath(new URL('../api', import.meta.url)), '');
const API = `http://127.0.0.1:${env.SIGAUD_PUERTO ?? '3000'}`;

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
