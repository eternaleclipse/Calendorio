import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';

test.describe('Event Types', () => {
  test('toggle all-day event', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.fill(SEL.dialogTitle, 'All Day Meeting');
    await page.click(SEL.dialogAllDay);
    await page.waitForTimeout(200);

    // All-day checkbox should be checked
    await expect(page.locator(SEL.dialogAllDay)).toBeChecked();

    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);

    // The event should appear in the all-day area
    const allDayEvents = await page.locator(`${SEL.allDayRow} ${SEL.eventBlock}, ${SEL.eventBlock}.all-day`).count();
    expect(allDayEvents).toBeGreaterThanOrEqual(1);
  });

  test('toggle break event', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.fill(SEL.dialogTitle, 'Break');
    await page.click(SEL.dialogBreak);
    await expect(page.locator(SEL.dialogBreak)).toBeChecked();

    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);
  });

  test('toggle uncertain/maybe event', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.fill(SEL.dialogTitle, 'Maybe Meeting');
    await page.click(SEL.dialogUncertain);
    await expect(page.locator(SEL.dialogUncertain)).toBeChecked();

    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);
  });

  test('toggle background/theme event', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.fill(SEL.dialogTitle, 'Theme Day');
    await page.click(SEL.dialogBackground);
    await expect(page.locator(SEL.dialogBackground)).toBeChecked();

    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);
  });
});
