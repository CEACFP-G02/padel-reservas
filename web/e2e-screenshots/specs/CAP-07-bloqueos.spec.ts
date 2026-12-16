import { Page, expect, test } from '@playwright/test';

import { capture } from '../capture';

const FIRST_DAY_AHEAD = 21;
const ATTEMPTS = 7;

const ddMmYyyy = (date: Date) =>
  [date.getDate(), date.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/') +
  `/${date.getFullYear()}`;

/** Creates a demo block through the UI; tries later days if a confirmed booking is in the way. */
async function createFutureBlock(page: Page): Promise<void> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const date = new Date();
    date.setDate(date.getDate() + FIRST_DAY_AHEAD + attempt);

    await page.getByTestId('create').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Pista' }).click();
    await page.getByRole('option').first().click();
    await dialog.getByLabel('Fecha').fill(ddMmYyyy(date));
    await dialog.getByLabel('Desde').fill('10:00');
    await dialog.getByLabel('Hasta').fill('12:00');
    await dialog.getByLabel('Motivo (opcional)').fill('Mantenimiento del césped');
    await dialog.getByRole('button', { name: 'Bloquear' }).click();

    const closed = dialog.waitFor({ state: 'detached' }).then(() => true);
    const failed = dialog.getByTestId('form-error').waitFor().then(() => false);
    if (await Promise.race([closed, failed])) return;
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
  }
  throw new Error('could not create a demo block');
}

test('CAP-07 court blocks', async ({ page }) => {
  await page.goto('/blocks');
  await page.waitForLoadState('networkidle');
  const rows = page.getByTestId('block-row');
  if ((await rows.count()) === 0) {
    console.log('CAP-07: no upcoming blocks, creating one through the UI');
    await createFutureBlock(page);
    await page.reload(); // drops the "Bloqueo creado" snackbar
  }
  await expect(rows.first()).toBeVisible();
  await capture(page, 'CAP-07-bloqueos');
});
