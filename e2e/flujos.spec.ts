import { expect, test } from '@playwright/test';
import { ingresar } from './ingreso.js';

test.describe('flujos de auditoría (02 §2)', () => {
  test('F-01 · el PAAR lista los planes y la Jefatura puede crear uno nuevo', async ({ page }) => {
    await ingresar(page, 'pvega');
    await page.goto('/paar');
    await expect(page.getByRole('button', { name: 'Nuevo plan' })).toBeVisible();
    await expect(page.getByText('2026').first()).toBeVisible();
  });

  test('F-02 · iniciar una actividad exige la declaración de independencia antes de confirmar', async ({
    page,
  }) => {
    await ingresar(page, 'rparedes');
    await page.goto('/paar');
    await page.getByText('2026').first().click();
    await page.getByRole('tab', { name: 'Actividades' }).click();
    await page
      .getByRole('button', { name: /^Iniciar / })
      .first()
      .click();
    const dialogo = page.getByRole('dialog').first();
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Iniciar', exact: true })).toBeDisabled();
    await dialogo.getByLabel('Programa de auditoría').fill('Programa de prueba E2E');
    await dialogo.getByLabel('Área a la que se notifica').selectOption({ index: 1 });
    await dialogo.getByLabel('Declaración de independencia').selectOption('sin_conflicto');
    await expect(dialogo.getByRole('button', { name: 'Iniciar', exact: true })).toBeEnabled();
  });

  test('F-03 · un plan aprobado no se edita directamente: se pide un cambio', async ({ page }) => {
    await ingresar(page, 'pvega');
    await page.goto('/paar');
    await page.getByText('2026').first().click();
    await expect(page.getByRole('heading', { name: 'PAAR 2026' })).toBeVisible();
    await page.getByRole('tab', { name: 'Actividades' }).click();
    await expect(page.getByRole('button', { name: /Solicitar cambio en/ }).first()).toBeVisible();
  });

  test('F-04 · el Auditor registra un informe de borrador', async ({ page }) => {
    await ingresar(page, 'rparedes');
    await page.goto('/informes');
    await page.getByRole('button', { name: 'Nuevo informe' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nuevo informe' });
    await dialogo.getByLabel('Asunto').fill(`Prueba E2E ${Date.now()}`);
    await dialogo.getByRole('button', { name: 'Registrar informe' }).click();
    await expect(page).toHaveURL(/\/informes\/[0-9a-f-]{36}$/);
  });

  test('F-04 · registrar sin asunto explica el campo faltante junto a él', async ({ page }) => {
    await ingresar(page, 'rparedes');
    await page.goto('/informes');
    await page.getByRole('button', { name: 'Nuevo informe' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nuevo informe' });
    await dialogo.getByRole('button', { name: 'Registrar informe' }).click();
    await expect(dialogo.getByLabel('Asunto')).toHaveAttribute('aria-invalid', 'true');
  });

  test('F-05 · el Auditado ve sus hallazgos asignados', async ({ page }) => {
    await ingresar(page, 'crios');
    await page.goto('/mis-hallazgos');
    await expect(page.getByRole('heading', { name: 'Hallazgos' })).toBeVisible();
    await expect(page.getByText('Mis compromisos')).toBeVisible();
  });

  test('F-09 · el Administrador abre el cambio de responsable de un área', async ({ page }) => {
    await ingresar(page, 'admin');
    await page.goto('/administracion/personas');
    await page.getByRole('tab', { name: 'Áreas' }).click();
    await page
      .getByRole('button', { name: /Cambiar el responsable de/ })
      .first()
      .click();
    await expect(page.getByRole('dialog', { name: /Cambiar el responsable de/ })).toBeVisible();
  });

  test('F-10 · el Administrador abre las suplencias de un área', async ({ page }) => {
    await ingresar(page, 'admin');
    await page.goto('/administracion/personas');
    await page.getByRole('tab', { name: 'Áreas' }).click();
    await page
      .getByRole('button', { name: /Más acciones de/ })
      .first()
      .click();
    await page.getByRole('menuitem', { name: 'Suplencias' }).click();
    await expect(page.getByRole('dialog', { name: /Suplencias de/ })).toBeVisible();
  });

  test('F-11 · la Jefatura ve el informe trimestral', async ({ page }) => {
    await ingresar(page, 'pvega');
    await page.goto('/trimestral');
    await expect(page.getByRole('heading', { name: 'Informe trimestral' })).toBeVisible();
  });

  test('F-12 · la revisión de accesos no certifica sin decidir cada cuenta', async ({ page }) => {
    await ingresar(page, 'pvega');
    await page.goto('/revision-accesos');
    const certificar = page.getByRole('button', { name: 'Certificar la revisión' });
    await expect(certificar).toBeVisible();
    await expect(certificar).toBeDisabled();
  });

  test('F-13 · la Jefatura ve la configuración de auditoría', async ({ page }) => {
    await ingresar(page, 'pvega');
    await page.goto('/configuracion');
    await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
  });
});
