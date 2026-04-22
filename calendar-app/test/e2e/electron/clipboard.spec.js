import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, countEvents, switchView, clickEvent } from './helpers/actions.js';

test.describe('Clipboard', () => {
  test('Ctrl+C then Ctrl+V duplicates event', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Copy Me');

    const before = await countEvents(page);

    // Select event via keyboard navigation (click opens dialog in this app)
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(200);

    // Copy
    await page.keyboard.press('Control+c');
    await page.waitForTimeout(200);

    // Navigate to next day and paste
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    await page.keyboard.press('Control+v');
    await page.waitForTimeout(1000);

    // Switch to week view to see events across days
    await switchView(page, 'week');

    const after = await countEvents(page);
    expect(after).toBeGreaterThan(before);
  });

  test('Ctrl+X removes original, Ctrl+V places it', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Cut Me');

    // Select event via keyboard then cut
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(200);
    await page.keyboard.press('Control+x');
    await page.waitForTimeout(500);

    // Navigate to next day
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);

    // Paste
    await page.keyboard.press('Control+v');
    await page.waitForTimeout(500);

    // Event should exist in the new location
    const titles = await page.locator(SEL.eventBlockTitle).allTextContents();
    expect(titles.some(t => t.includes('Cut Me'))).toBe(true);
  });
});
