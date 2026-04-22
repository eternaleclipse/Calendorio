import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';

test.describe('Dialogs', () => {
  test('Escape closes event dialog', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });
    await expect(page.locator(SEL.modal)).toBeVisible();

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    // Modal overlay should be hidden
    await expect(page.locator(SEL.modalOverlay)).toHaveClass(/hidden/);
  });

  test('modal overlay visible when dialog is open', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    // Overlay should be visible (not have hidden class)
    await expect(page.locator(SEL.modalOverlay)).not.toHaveClass(/hidden/);

    await page.keyboard.press('Escape');
  });

  test('dialog has titlebar', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await expect(page.locator(SEL.modalTitlebar)).toBeVisible();

    await page.keyboard.press('Escape');
  });
});
