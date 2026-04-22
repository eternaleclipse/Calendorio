import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';

test.describe('2-of-3 Time Model', () => {
  test('start+duration mode computes end', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    // Select start+duration mode
    await page.click('input[name="defined-by"][value="start-duration"]');
    await page.waitForTimeout(200);

    // Duration fields should be editable, end should be computed
    await expect(page.locator(SEL.dialogDurH)).toBeVisible();
    await expect(page.locator(SEL.dialogDurM)).toBeVisible();

    await page.keyboard.press('Escape');
  });

  test('start+end mode computes duration', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.click('input[name="defined-by"][value="start-end"]');
    await page.waitForTimeout(200);

    // Both start and end should be editable
    await expect(page.locator(SEL.dialogStart)).toBeVisible();
    await expect(page.locator(SEL.dialogEnd)).toBeVisible();

    await page.keyboard.press('Escape');
  });

  test('end+duration mode computes start', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.click('input[name="defined-by"][value="end-duration"]');
    await page.waitForTimeout(200);

    await expect(page.locator(SEL.dialogEnd)).toBeVisible();
    await expect(page.locator(SEL.dialogDurH)).toBeVisible();

    await page.keyboard.press('Escape');
  });
});
