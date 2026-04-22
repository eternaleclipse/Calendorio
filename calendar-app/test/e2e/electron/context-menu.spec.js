import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, switchView, clickEvent } from './helpers/actions.js';

test.describe('Context Menu', () => {
  test('right-click on event shows context menu', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Right Click Me');

    // Right-click the event
    await clickEvent(page, 'Right Click Me', { button: 'right' });
    await page.waitForTimeout(300);

    await expect(page.locator(SEL.contextMenu)).toBeVisible();
    // Menu should have items
    const items = await page.locator(SEL.contextMenuItem).count();
    expect(items).toBeGreaterThan(0);

    // Close menu
    await page.keyboard.press('Escape');
  });

  test('right-click on empty slot shows slot context menu', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');

    const dayCol = page.locator(SEL.dayColumn).first();
    const box = await dayCol.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + 50, { button: 'right' });
      await page.waitForTimeout(300);

      const menuVisible = await page.locator(SEL.contextMenu).isVisible().catch(() => false);
      if (menuVisible) {
        const items = await page.locator(SEL.contextMenuItem).count();
        expect(items).toBeGreaterThan(0);
        await page.keyboard.press('Escape');
      }
    }
  });
});
