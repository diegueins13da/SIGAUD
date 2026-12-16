import { expect, test } from '@playwright/test';
import { ingresar } from './ingreso.js';

test.describe('revisión de diseño (06 §2, RNF de adaptabilidad)', () => {
  test('H-A3 · el modal del hallazgo cabe en 768 px y sus botones quedan a la vista', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await ingresar(page, 'rparedes');
    await page.goto('/informes');
    await page.locator('a[href^="/informes/"]').first().click();
    await page.getByRole('button', { name: 'Agregar hallazgo' }).first().click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    const caja = await dialogo.boundingBox();
    expect(caja?.height ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(1024);
    const boton = dialogo.getByRole('button', { name: 'Agregar hallazgo' });
    await boton.scrollIntoViewIfNeeded();
    await expect(boton).toBeInViewport();
  });

  test('H-A7 · a 1440 px la barra lateral muestra las etiquetas', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ingresar(page, 'rparedes');
    const menu = page.getByRole('navigation', { name: 'Navegación principal' });
    await expect(menu.getByText('Hallazgos', { exact: true })).toBeVisible();
  });
});
