import { expect, test, type Page } from '@playwright/test';
import { ingresar } from './ingreso.js';

/**
 * Abre el hallazgo de la demostración por su código (la semilla es fija: 05-R de INT2026-1 está en
 * «esperando respuesta» y lo tiene el titular de Contador General). El código lleva a la ficha del hallazgo.
 */
async function abrirHallazgo(pagina: Page, codigo: string): Promise<void> {
  await pagina.goto('/hallazgos');
  await pagina.getByRole('link', { name: codigo, exact: true }).first().click();
  await expect(pagina).toHaveURL(/\/hallazgos\/[0-9a-f-]{36}$/);
}

test.describe('respuesta, cierre, reprogramación y verificación (F-05 a F-08)', () => {
  test('F-05 · el titular responde al hallazgo y la respuesta exige los datos del plan', async ({
    page,
  }) => {
    await ingresar(page, 'fyanez');
    await abrirHallazgo(page, 'INT2026-1-05-R');
    await page.getByRole('button', { name: 'Responder al hallazgo' }).click();
    const dialogo = page.getByRole('dialog').first();
    await expect(dialogo).toBeVisible();
    await dialogo.getByLabel('¿Cómo responde el área?').selectOption('acepta');
    await dialogo.getByRole('button', { name: 'Enviar respuesta' }).click();
    await expect(dialogo.getByLabel('Acción que se tomará')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(dialogo).toBeVisible();
  });

  test('F-06 · la Jefatura de auditoría valida o devuelve las evidencias enviadas', async ({
    page,
  }) => {
    await ingresar(page, 'pvega');
    await abrirHallazgo(page, 'INF2026-2-01');
    await expect(page.getByRole('button', { name: 'Aprobar el cierre' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Devolver el cierre' })).toBeVisible();
  });

  test('F-07 · el titular solicita una reprogramación y el envío exige los datos', async ({
    page,
  }) => {
    await ingresar(page, 'psalazar');
    await abrirHallazgo(page, 'INT2026-3-01');
    await page.getByRole('button', { name: 'Solicitar reprogramación' }).click();
    const dialogo = page.getByRole('dialog').first();
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click();
    await expect(dialogo.locator('[aria-invalid="true"]').first()).toBeVisible();
    await expect(dialogo).toBeVisible();
  });

  test('F-08 · la verificación posterior aparece en el hallazgo completado', async ({ page }) => {
    await ingresar(page, 'fyanez');
    await abrirHallazgo(page, 'INT2026-1-05');
    await expect(page.getByRole('heading', { name: 'Verificación posterior' })).toBeVisible();
  });

  test('F-04 · un informe nuevo no se puede emitir y el sistema dice qué falta', async ({
    page,
  }) => {
    await ingresar(page, 'rparedes');
    await page.goto('/informes');
    await page.getByRole('button', { name: 'Nuevo informe' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nuevo Informe' });
    await dialogo.getByLabel('Asunto').fill(`Informe de prueba E2E ${Date.now()}`);
    await dialogo.getByRole('button', { name: 'Registrar informe' }).click();
    await expect(page).toHaveURL(/\/informes\/[0-9a-f-]{36}$/);
    await expect(page.getByText(/Faltan requisitos para emitir/)).toBeVisible();
  });
});
