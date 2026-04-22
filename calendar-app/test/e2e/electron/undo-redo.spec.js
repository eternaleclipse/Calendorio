import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, countEvents, switchView } from './helpers/actions.js';

test.describe('Undo / Redo', () => {
  test('Ctrl+Z undoes event creation', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');

    const before = await countEvents(page);
    await createEventViaSpace(page, 'Undo This');
    const afterCreate = await countEvents(page);
    expect(afterCreate).toBeGreaterThan(before);

    // Undo
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(500);

    const afterUndo = await countEvents(page);
    expect(afterUndo).toBe(before);
  });

  test('Ctrl+Shift+Z redoes undone action', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');

    await createEventViaSpace(page, 'Redo This');
    const afterCreate = await countEvents(page);

    // Undo
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(500);

    // Redo
    await page.keyboard.press('Control+Shift+z');
    await page.waitForTimeout(500);

    const afterRedo = await countEvents(page);
    expect(afterRedo).toBe(afterCreate);
  });

  test('undo toast appears after undo', async ({ app }) => {
    const { page } = app;
    await createEventViaSpace(page, 'Toast Test');

    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);

    // A toast notification should appear
    const toast = page.locator(SEL.toast);
    await expect(toast).toBeVisible({ timeout: 3000 });
  });
});
