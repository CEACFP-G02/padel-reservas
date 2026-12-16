import { test } from '@playwright/test';

import { capture } from '../capture';
import { requireEnv } from '../env';

test.use({ storageState: { cookies: [], origins: [] } });

test('CAP-01 login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(requireEnv('OWNER_EMAIL'));
  await page.getByLabel('Contraseña').fill(requireEnv('OWNER_PASSWORD'));
  await page.getByLabel('Contraseña').blur();
  await capture(page, 'CAP-01-login');
});
