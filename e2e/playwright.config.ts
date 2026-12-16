import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de punta a punta (09 §3). Corren contra una base de pruebas con la demostración cargada:
 *   1. crear una base vacía (por ejemplo `sigaud_e2e`) y aplicar las migraciones;
 *   2. `SIGAUD_URL_BASE_DATOS_E2E=<url> npm run bd:sembrar:demo` (con la misma URL en SIGAUD_URL_BASE_DATOS);
 *   3. `SIGAUD_URL_BASE_DATOS_E2E=<url> npm run e2e`.
 * El servidor de prueba siempre se levanta nuevo con esa base; no reutiliza uno que ya esté corriendo.
 */
const urlBaseDatosE2e = process.env.SIGAUD_URL_BASE_DATOS_E2E;
if (!urlBaseDatosE2e) {
  throw new Error('Defina SIGAUD_URL_BASE_DATOS_E2E con la base de pruebas (no la de desarrollo).');
}
// Protección: las pruebas escriben datos; nunca deben correr sobre una base que no sea de prueba.
if (!/\/sigaud_e2e\b/.test(urlBaseDatosE2e)) {
  throw new Error('La base de pruebas debe llamarse sigaud_e2e. Revise SIGAUD_URL_BASE_DATOS_E2E.');
}

// Puertos propios de la prueba: no chocan con el desarrollo (3100 y 5173).
const PUERTO_API = 3180;
const PUERTO_WEB = 5180;

export default defineConfig({
  globalSetup: './esperar-api.ts',
  testDir: '.',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PUERTO_WEB}`,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npm run dev',
    cwd: '..',
    url: `http://localhost:${PUERTO_WEB}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      SIGAUD_URL_BASE_DATOS: urlBaseDatosE2e,
      SIGAUD_PUERTO: String(PUERTO_API),
      SIGAUD_PUERTO_WEB: String(PUERTO_WEB),
      SIGAUD_URL_PUBLICA: `http://localhost:${PUERTO_WEB}`,
      SIGAUD_ORIGENES_PERMITIDOS: `http://localhost:${PUERTO_WEB}`,
    },
  },
});
