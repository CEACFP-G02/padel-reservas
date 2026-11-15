import { expect, test } from '@playwright/test';

import { capture } from '../capture';

test('CAP-04 schedule matrix with a day popover', async ({ page }) => {
  await page.goto('/schedules');
  const row = page.locator('[data-testid="court-row"]:not(.missing)').first();
  await expect(row).toBeVisible();
  // Second cell = Tuesday of the first court that has a schedule.
  await row.locator('app-schedule-cell button').nth(1).click();
  await expect(page.locator('.popover[role="dialog"]')).toBeVisible();
  await capture(page, 'CAP-04-horario-precio');
});
