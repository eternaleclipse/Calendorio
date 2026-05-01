import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { openCommandPalette } from './helpers/actions.js';

test.describe('Command Palette', () => {
  test('Ctrl+Shift+P opens command palette', async ({ app }) => {
    const { page } = app;
    await openCommandPalette(page);

    const palette = page.locator('.palette-overlay');
    await expect(palette).toBeVisible();

    await page.keyboard.press('Escape');
  });

  test('typing filters command list', async ({ app }) => {
    const { page } = app;
    await openCommandPalette(page);

    // Type to filter
    await page.keyboard.type('day');
    await page.waitForTimeout(300);

    // Filtered results should appear
    const items = page.locator('.palette-overlay .palette-item');
    const count = await items.count();
    expect(count).toBeGreaterThanOrEqual(1);

    await page.keyboard.press('Escape');
  });

  test('selecting a command executes it', async ({ app }) => {
    const { page } = app;
    await openCommandPalette(page);

    // Type a specific action
    await page.keyboard.type('day view');
    await page.waitForTimeout(300);

    // Press Enter to execute
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Should have switched to day view (1 column)
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(1);
  });
});
