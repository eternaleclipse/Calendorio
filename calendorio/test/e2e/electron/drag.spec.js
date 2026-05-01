import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, switchView } from './helpers/actions.js';

test.describe('Drag Operations', () => {
  test('drag event to move it', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Drag Me');

    const block = page.locator(SEL.eventBlock + ':has-text("Drag Me")');
    const box = await block.boundingBox();
    if (!box) return;

    const startX = box.x + box.width / 2;
    const startY = box.y + box.height / 2;
    const endY = startY + 100; // drag down ~100px

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, endY, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(500);

    // Event should have moved (new top > old top)
    const afterBox = await block.boundingBox();
    if (afterBox) {
      expect(afterBox.y).toBeGreaterThan(box.y);
    }
  });

  test('drag bottom edge to resize event', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Resize Drag');

    const block = page.locator(SEL.eventBlock + ':has-text("Resize Drag")');
    const box = await block.boundingBox();
    if (!box) return;

    // Target bottom edge of the event block
    const edgeX = box.x + box.width / 2;
    const edgeY = box.y + box.height - 2;
    const dragToY = edgeY + 60;

    await page.mouse.move(edgeX, edgeY);
    await page.mouse.down();
    await page.mouse.move(edgeX, dragToY, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(500);

    const afterBox = await block.boundingBox();
    if (afterBox) {
      expect(afterBox.height).toBeGreaterThan(box.height);
    }
  });
});
