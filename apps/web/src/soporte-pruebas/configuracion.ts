import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Radix usa estas APIs del navegador que jsdom no trae.
class ObservadorTamano {
  observe(): void {
    /* sin efecto en las pruebas */
  }
  unobserve(): void {
    /* sin efecto en las pruebas */
  }
  disconnect(): void {
    /* sin efecto en las pruebas */
  }
}
globalThis.ResizeObserver = ObservadorTamano;
Element.prototype.hasPointerCapture = () => false;
Element.prototype.scrollIntoView = () => undefined;

// Chart.js dibuja en un lienzo que jsdom no implementa: sin contexto, el gráfico se omite en silencio.
HTMLCanvasElement.prototype.getContext = () => null;

// Con toda la suite corriendo en paralelo el equipo se carga y una pantalla tarda más de un segundo en dibujarse: la
// espera por defecto (1 s) hacía fallar pruebas correctas de forma intermitente.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => {
  cleanup();
});
