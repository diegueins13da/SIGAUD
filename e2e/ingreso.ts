import { expect, type Page } from '@playwright/test';

/** Contraseña de las cuentas de demostración (semilla-demo). Es un valor de prueba, nunca de una cooperativa. */
export const CLAVE_DEMO = 'demo';

/** El API limita los intentos de ingreso por IP a 10 por minuto (08 §6). Las pruebas esperan la ventana. */
const MENSAJE_LIMITE = /Hizo demasiados intentos/;
const PAUSA_LIMITE_MS = 61_000;
const MAXIMO_INTENTOS = 3;

/**
 * Ingresa con usuario y contraseña. Si el API responde con el límite de intentos, espera la ventana y
 * vuelve a intentarlo; no cambia el límite del servidor.
 */
export async function ingresar(pagina: Page, usuario: string, clave = CLAVE_DEMO): Promise<void> {
  for (let intento = 1; intento <= MAXIMO_INTENTOS; intento++) {
    await pagina.goto('/ingreso');
    await pagina.getByLabel('Usuario').fill(usuario);
    await pagina.getByLabel('Contraseña').fill(clave);
    await pagina.getByRole('button', { name: 'Ingresar' }).click();
    const menu = pagina.getByRole('navigation', { name: 'Navegación principal' });
    const limite = pagina.getByText(MENSAJE_LIMITE);
    await expect(menu.or(limite).or(pagina.getByText('no son correctos.'))).toBeVisible({
      timeout: 15_000,
    });
    if (!(await limite.isVisible())) return;
    await pagina.waitForTimeout(PAUSA_LIMITE_MS);
  }
  throw new Error('El ingreso sigue limitado tras varios intentos');
}
