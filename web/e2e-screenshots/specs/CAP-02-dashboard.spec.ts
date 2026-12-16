import { expect, test } from '@playwright/test';

import { capture } from '../capture';

test('CAP-02 dashboard with data', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page.getByTestId('stat')).toHaveCount(5);
  await expect(page.locator('app-line-chart canvas')).toHaveCount(2);
  // Chart.js animates the lines for ~1 s after the canvases appear.
  await capture(page, 'CAP-02-dashboard', 1200);
});
