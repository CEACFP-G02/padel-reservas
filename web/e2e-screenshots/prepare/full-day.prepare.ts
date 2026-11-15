import { expect, test } from '@playwright/test';

/**
 * Opt-in data prep for mobile CAP-11 (`npm run screenshots:prepare`): blocks the first two courts for a whole day
 * FULL_DAY_AHEAD days ahead, through the owner UI, so a 4-court search that day has no room while nearby days do.
 */
const FULL_DAY_AHEAD = 20;
const COURTS_TO_BLOCK = 2;
const REASON = 'Torneo del club';

const ddMmYyyy = (date: Date) =>
  [date.getDate(), date.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/') +
  `/${date.getFullYear()}`;

test('block two courts for a whole day', async ({ page }) => {
  const date = new Date();
  date.setDate(date.getDate() + FULL_DAY_AHEAD);
  await page.goto('/blocks');
  await page.waitForLoadState('networkidle');
  // Blocks may overlap, so skip when a previous run already created them.
  if ((await page.getByTestId('block-row').filter({ hasText: REASON }).count()) >= COURTS_TO_BLOCK) return;

  for (let court = 0; court < COURTS_TO_BLOCK; court++) {
    await page.getByTestId('create').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Pista' }).click();
    await page.getByRole('option').nth(court).click();
    await dialog.getByLabel('Fecha').fill(ddMmYyyy(date));
    await dialog.getByLabel('Desde').fill('00:00');
    await dialog.getByLabel('Hasta').fill('23:59');
    await dialog.getByLabel('Motivo (opcional)').fill(REASON);
    await dialog.getByRole('button', { name: 'Bloquear' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
