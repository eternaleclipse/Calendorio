import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, switchView } from './helpers/actions.js';

test.describe('Quick Edit', () => {
  test('Shift+ArrowDown moves event later', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Movable Event');

    // Select event via keyboard navigation (not click, which opens dialog)
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(200);

    const before = await page.locator(SEL.eventBlock + ':has-text("Movable Event")').boundingBox();

    // Move down
    await page.keyboard.press('Shift+ArrowDown');
    await page.waitForTimeout(500);

    const after = await page.locator(SEL.eventBlock + ':has-text("Movable Event")').boundingBox();
    if (before && after) {
      expect(after.y).toBeGreaterThan(before.y);
    }
  });

  test('Shift+ArrowUp moves event earlier', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Move Up Event');

    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(200);

    const before = await page.locator(SEL.eventBlock + ':has-text("Move Up Event")').boundingBox();

    await page.keyboard.press('Shift+ArrowUp');
    await page.waitForTimeout(500);

    const after = await page.locator(SEL.eventBlock + ':has-text("Move Up Event")').boundingBox();
    if (before && after) {
      expect(after.y).toBeLessThan(before.y);
    }
  });

  test('Ctrl+ArrowDown resizes event longer', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Resize Event');

    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(200);

    const before = await page.locator(SEL.eventBlock + ':has-text("Resize Event")').boundingBox();

    await page.keyboard.press('Control+ArrowDown');
    await page.waitForTimeout(500);

    const after = await page.locator(SEL.eventBlock + ':has-text("Resize Event")').boundingBox();
    if (before && after) {
      expect(after.height).toBeGreaterThan(before.height);
    }
  });
});
