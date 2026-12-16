import { Page, Response, expect, test } from '@playwright/test';

import { capture } from '../capture';

const MAX_DAYS_BACK = 30;

const isDayOccupancy = (response: Response) =>
  response.url().includes('/stats/occupancy/day?') && response.request().method() === 'GET';

async function totalBooked(response: Response): Promise<number> {
  return ((await response.json()) as { totalBooked: number }).totalBooked;
}

async function stepBackToDayWithBookings(page: Page, first: Response): Promise<void> {
  let booked = await totalBooked(first);
  for (let back = 0; booked === 0 && back < MAX_DAYS_BACK; back++) {
    const next = page.waitForResponse(isDayOccupancy);
    await page.getByTestId('prev-day').click();
    booked = await totalBooked(await next);
  }
  expect(booked, `no bookings found in the last ${MAX_DAYS_BACK} days`).toBeGreaterThan(0);
}

test('CAP-05 occupancy calendar with one slot expanded', async ({ page }) => {
  const first = page.waitForResponse(isDayOccupancy);
  await page.goto('/availability');
  await stepBackToDayWithBookings(page, await first);

  const bookedRow = page.locator('app-slot-row').filter({
    has: page.getByTestId('count').filter({ hasText: /^\s*[1-9]/ }),
  });
  await bookedRow.first().getByTestId('row-header').click();
  await expect(bookedRow.first().getByTestId('row-header')).toHaveAttribute('aria-expanded', 'true');
  await capture(page, 'CAP-05-calendario-ocupacion');
});
