import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { ingresar } from './ingreso.js';

/**
 * Flujos que cambian datos: emisión del informe (F-04), aprobación del cierre (F-06) y verificación
 * posterior con resultado confirmado y con reincidencia (F-08). La base de pruebas se recrea antes de
 * cada corrida (e2e/preparar-bd.mjs), así que cada prueba parte del estado de la demostración.
 */

async function abrirInforme(pagina: Page, codigo: string): Promise<void> {
  await pagina.goto('/informes');
  await pagina.getByRole('link', { name: codigo, exact: true }).first().click();
  await expect(pagina).toHaveURL(/\/informes\/[0-9a-f-]{36}$/);
}

async function abrirHallazgo(pagina: Page, codigo: string): Promise<void> {
  await pagina.goto('/hallazgos');
  await pagina.getByRole('link', { name: codigo, exact: true }).first().click();
  await expect(pagina).toHaveURL(/\/hallazgos\/[0-9a-f-]{36}$/);
}

/** Una sesión aparte (otro usuario) con la misma dirección de la aplicación. */
async function nuevaSesion(
  navegador: Browser,
  direccion: string | undefined,
): Promise<BrowserContext> {
  if (!direccion) throw new Error('La configuración de Playwright no define baseURL.');
  return navegador.newContext({ baseURL: direccion });
}

/** Los diálogos de confirmación son «alertdialog»; los formularios, «dialog». */
function dialogoAbierto(pagina: Page): Locator {
  return pagina.getByRole('alertdialog').or(pagina.getByRole('dialog')).first();
}

test.describe('emisión, cierre y verificación con cambio de estado', () => {
  // Las pruebas comparten el hallazgo INF2026-2-01: el cierre aprobado en F-06 es el punto de partida de F-08.
  test.describe.configure({ mode: 'serial' });

  test('F-04 · el dueño registra la reunión de cierre y la Jefatura emite el informe', async ({
    page,
    browser,
  }) => {
    // La reunión de cierre solo la registra quien creó el informe (dueño); la emisión es de la Jefatura.
    const contextoDueno = await nuevaSesion(browser, test.info().project.use.baseURL);
    try {
      const dueno = await contextoDueno.newPage();
      await ingresar(dueno, 'amolina');
      await abrirInforme(dueno, 'INF2026-3');
      await dueno.getByRole('button', { name: 'Registrar reunión' }).click();
      const reunion = dialogoAbierto(dueno);
      await expect(reunion).toBeVisible();
      await reunion.getByLabel('Fecha de la reunión').fill('2026-12-10');
      await reunion.getByLabel('Número de acta').fill('ACT-E2E-01');
      await reunion.getByLabel('Asistentes').fill('Gerencia y Jefatura de Auditoría');
      await reunion.getByLabel('El área entregó respuesta escrita dentro del plazo').check();
      await reunion.getByRole('button', { name: 'Registrar reunión', exact: true }).click();
      await expect(dueno.getByText('Reunión de cierre registrada.').first()).toBeVisible();
    } finally {
      await contextoDueno.close();
    }

    // La Jefatura da el visto bueno al papel pendiente y emite el informe.
    await ingresar(page, 'pvega');
    await abrirInforme(page, 'INF2026-3');
    await page
      .getByRole('button', { name: /Dar visto bueno/ })
      .first()
      .click();
    await expect(page.getByText('Visto bueno registrado.').first()).toBeVisible();

    await page.getByRole('button', { name: 'Emitir informe' }).click();
    const dialogo = dialogoAbierto(page);
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Emitir', exact: true }).click();

    await expect(page.getByText('Informe emitido.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Emitir informe' })).toHaveCount(0);
  });

  test('F-06 · la Jefatura aprueba el cierre de un hallazgo de riesgo alto y queda completado', async ({
    page,
  }) => {
    await ingresar(page, 'pvega');
    await abrirHallazgo(page, 'INF2026-2-01');
    await page.getByRole('button', { name: 'Aprobar el cierre' }).click();
    const dialogo = dialogoAbierto(page);
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Aprobar el cierre', exact: true }).click();

    await expect(
      page.getByText('Cierre aprobado; el hallazgo quedó completado.').first(),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aprobar el cierre' })).toHaveCount(0);
  });

  test('F-08 · el auditor que levantó el hallazgo registra la verificación posterior', async ({
    browser,
  }) => {
    // Dos ingresos seguidos pueden esperar la ventana del límite de intentos (ver e2e/ingreso.ts).
    test.setTimeout(300_000);
    // El cierre lo aprobó la prueba anterior (modo serie): eso programó la verificación.
    // La verificación la registra quien levantó el hallazgo (el auditor), en su propia sesión.
    const contexto = await nuevaSesion(browser, test.info().project.use.baseURL);
    try {
      const titular = await contexto.newPage();
      await ingresar(titular, 'amolina');
      await abrirHallazgo(titular, 'INF2026-2-01');
      await titular.getByRole('button', { name: 'Registrar la verificación' }).click();
      const dialogo = dialogoAbierto(titular);
      await expect(dialogo).toBeVisible();
      await dialogo.getByLabel('Resultado').selectOption('confirmada');
      await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click();
      await expect(titular.getByText('Verificación registrada.').first()).toBeVisible();
    } finally {
      await contexto.close();
    }
  });
});
