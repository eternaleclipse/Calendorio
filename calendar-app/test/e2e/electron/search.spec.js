import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, switchView } from './helpers/actions.js';

test.describe('Search', () => {
  test('Ctrl+F opens search panel', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Control+f');
    await page.waitForTimeout(500);

    // Search panel should be visible in the sidebar
    const panel = page.locator(SEL.searchPanel).or(page.locator('.search-wrapper'));
    await expect(panel).toBeVisible({ timeout: 3000 });

    await page.keyboard.press('Escape');
  });

  test('search finds events by title', async ({ app }) => {
    const { page } = app;
    await createEventViaSpace(page, 'Unique Searchable Title');

    await page.keyboard.press('Control+f');
    await page.waitForTimeout(500);

    // Type in search
    const searchInput = page.locator('input[type="text"]:focus').or(page.locator('.search-input'));
    await searchInput.fill('Unique Searchable');
    await page.waitForTimeout(500);

    // Results should appear
    const results = page.locator('.search-result-item');
    const count = await results.count();
    expect(count).toBeGreaterThanOrEqual(1);

    await page.keyboard.press('Escape');
  });
});
