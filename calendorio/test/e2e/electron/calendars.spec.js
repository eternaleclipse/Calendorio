import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';

test.describe('Calendars', () => {
  test('default Local calendar exists in sidebar', async ({ app }) => {
    const { page } = app;
    const sidebar = page.locator(SEL.sidebar);
    await expect(sidebar).toBeVisible();

    // The default "Local" calendar should be visible
    const localCal = sidebar.locator('.calendar-name', { hasText: 'Local' });
    await expect(localCal).toBeVisible();
  });

  test('calendar visibility toggle hides/shows events', async ({ app }) => {
    const { page } = app;
    // Create an event in the Local calendar
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });
    await page.fill(SEL.dialogTitle, 'Visible Event');
    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);

    // Verify event is visible
    const titles = await page.locator(SEL.eventBlockTitle).allTextContents();
    expect(titles).toContain('Visible Event');

    // Toggle visibility of Local calendar (eye icon button in sidebar)
    const visToggle = page.locator('.calendar-visibility-btn').first();
    await visToggle.click();
    await page.waitForTimeout(500);

    // Event should be hidden
    const afterTitles = await page.locator(SEL.eventBlockTitle).allTextContents();
    expect(afterTitles).not.toContain('Visible Event');

    // Toggle back
    await visToggle.click();
    await page.waitForTimeout(500);
  });
});
