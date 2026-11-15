import { expect, test } from '@playwright/test';

import { capture } from '../capture';

test('CAP-08 credit pack prices', async ({ page }) => {
  await page.goto('/credit-packs');
  await expect(page.getByTestId('pack-row').first()).toBeVisible();
  await capture(page, 'CAP-08-packs-credito');
});
