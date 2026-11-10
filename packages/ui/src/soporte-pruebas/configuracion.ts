import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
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

afterEach(() => {
  cleanup();
});
