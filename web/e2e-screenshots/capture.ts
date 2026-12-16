import { Page } from '@playwright/test';
import { resolve } from 'node:path';

const outDir = resolve(__dirname, '../../docs/screenshots/web');

/** Waits for the page to settle and saves docs/screenshots/web/<name>.png (viewport only, no cursor or caret). */
export async function capture(page: Page, name: string, extraSettleMs = 0): Promise<void> {
  await page.addStyleTag({ content: '*, *::before, *::after { cursor: none !important; }' });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(400 + extraSettleMs);
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: false, caret: 'hide' });
}
