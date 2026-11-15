import { expect, test } from '@playwright/test';

import { capture } from '../capture';

test('CAP-03 courts list with the edit dialog', async ({ page }) => {
  await page.goto('/courts');
  const firstRow = page.getByTestId('court-row').first();
  await expect(firstRow).toBeVisible();
  await firstRow.getByTestId('edit').click();
  await expect(page.getByRole('dialog').getByText('Editar pista')).toBeVisible();
  await capture(page, 'CAP-03-pistas');
});
