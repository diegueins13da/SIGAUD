import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './ingreso.js';

function menu(pagina: Page) {
  return pagina.getByRole('navigation', { name: 'Navegación principal' });
}

test.describe('ingreso y menú por rol (F-01, matriz de 02 §3)', () => {
  test('contraseña incorrecta: explica el error y no entra', async ({ page }) => {
    await ingresar(page, 'rparedes', 'incorrecta');
    await expect(page.getByText('El usuario o la contraseña no son correctos.')).toBeVisible();
    await expect(page).toHaveURL(/\/ingreso/);
  });

  test('auditor: ve Hallazgos y no ve Personas y áreas', async ({ page }) => {
    await ingresar(page, 'rparedes');
    await expect(menu(page).getByRole('link', { name: 'Hallazgos' })).toBeVisible();
    await expect(menu(page).getByRole('link', { name: 'Personas y áreas' })).toHaveCount(0);
  });

  test('jefatura: ve el PAAR y la revisión de accesos', async ({ page }) => {
    await ingresar(page, 'pvega');
    await expect(menu(page).getByRole('link', { name: 'PAAR' })).toBeVisible();
    await expect(menu(page).getByRole('link', { name: 'Revisión de accesos' })).toBeVisible();
  });

  test('auditado: ve Mis hallazgos y no ve Configuración', async ({ page }) => {
    await ingresar(page, 'crios');
    await expect(menu(page).getByRole('link', { name: 'Mis hallazgos' })).toBeVisible();
    await expect(menu(page).getByRole('link', { name: 'Configuración' })).toHaveCount(0);
  });

  test('administrador: solo administración, sin contenido de auditoría (SoD-2)', async ({
    page,
  }) => {
    await ingresar(page, 'admin');
    await expect(menu(page).getByRole('link', { name: 'Personas y áreas' })).toBeVisible();
    await expect(menu(page).getByRole('link', { name: 'Hallazgos' })).toHaveCount(0);
    await expect(menu(page).getByRole('link', { name: 'Informes' })).toHaveCount(0);
  });
});
