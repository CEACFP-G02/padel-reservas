import { expect, test as setup } from '@playwright/test';

import { OWNER_STATE, requireEnv } from './env';

setup('log in once as OWNER', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(requireEnv('OWNER_EMAIL'));
  await page.getByLabel('Contraseña').fill(requireEnv('OWNER_PASSWORD'));
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.context().storageState({ path: OWNER_STATE });
});
