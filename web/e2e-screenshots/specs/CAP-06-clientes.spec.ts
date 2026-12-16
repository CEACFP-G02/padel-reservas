import { expect, test } from '@playwright/test';

import { capture } from '../capture';

test('CAP-06 clients list with the edit dialog', async ({ page }) => {
  await page.goto('/clients');
  const firstRow = page.getByTestId('client-row').first();
  await expect(firstRow).toBeVisible();
  await firstRow.getByTestId('edit').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capture(page, 'CAP-06-clientes');
});
