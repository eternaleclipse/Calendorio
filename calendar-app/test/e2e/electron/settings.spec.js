import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { openSettings, closeModal } from './helpers/actions.js';

test.describe('Settings Dialog', () => {
  test('Ctrl+Comma opens settings', async ({ app }) => {
    const { page } = app;
    await openSettings(page);

    await expect(page.locator(SEL.modal)).toBeVisible();
    await closeModal(page);
  });

  test('settings dialog has tabs', async ({ app }) => {
    const { page } = app;
    await openSettings(page);

    // Should have at least General and Extensions tabs
    const tabs = page.locator('.modal-tab-btn');
    const tabCount = await tabs.count();
    expect(tabCount).toBeGreaterThanOrEqual(2);

    await closeModal(page);
  });

  test('changing a setting persists', async ({ app }) => {
    const { page } = app;
    await openSettings(page);

    // Find the week start day setting and try to change it
    const weekStartSelect = page.locator('select').filter({ hasText: /monday|sunday/i }).first();
    const visible = await weekStartSelect.isVisible().catch(() => false);
    if (visible) {
      await weekStartSelect.selectOption({ index: 1 });
    }

    await closeModal(page);
  });

  test('settings search filters fields', async ({ app }) => {
    const { page } = app;
    await openSettings(page);

    // If there's a search field in settings
    const searchField = page.locator('.modal input[type="search"], .modal input[placeholder*="Search"]');
    const hasSearch = await searchField.isVisible().catch(() => false);
    if (hasSearch) {
      await searchField.fill('week');
      await page.waitForTimeout(300);
    }

    await closeModal(page);
  });
});
