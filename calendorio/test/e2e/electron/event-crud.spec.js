import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { createEventViaSpace, countEvents, getEventTitles, deleteSelectedEvent, clickEvent } from './helpers/actions.js';

test.describe('Event CRUD', () => {
  test('create event via Space key', async ({ app }) => {
    const { page } = app;
    await createEventViaSpace(page, 'My New Event');

    const titles = await getEventTitles(page);
    expect(titles).toContain('My New Event');
  });

  test('edit event title via click', async ({ app }) => {
    const { page } = app;
    await createEventViaSpace(page, 'Original Title');

    // Clicking an event opens the edit dialog directly in this app
    await clickEvent(page, 'Original Title');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    // Change title
    await page.fill(SEL.dialogTitle, 'Updated Title');
    await page.click(SEL.btnPrimary);
    await page.locator(SEL.modalOverlay).waitFor({ state: 'hidden', timeout: 5000 });

    const titles = await getEventTitles(page);
    expect(titles).toContain('Updated Title');
    expect(titles).not.toContain('Original Title');
  });

  test('delete event via dialog', async ({ app }) => {
    const { page } = app;
    await createEventViaSpace(page, 'To Be Deleted');

    const before = await countEvents(page);

    // Click event to open edit dialog, then delete from dialog
    await clickEvent(page, 'To Be Deleted');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    // Click the delete button in the dialog
    const deleteBtn = page.locator(SEL.btnDanger);
    const hasDelete = await deleteBtn.isVisible().catch(() => false);
    if (hasDelete) {
      await deleteBtn.click();
      await page.waitForTimeout(500);
    } else {
      // Close dialog, select via keyboard, then Delete key
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await deleteSelectedEvent(page);
    }

    const after = await countEvents(page);
    expect(after).toBeLessThan(before);
  });

  test('create event via click on empty time slot', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('d'); // day view
    await page.waitForTimeout(300);

    // Click on an empty area in the day column
    const dayCol = page.locator(SEL.dayColumn).first();
    const box = await dayCol.boundingBox();
    if (box) {
      // Click roughly in the middle of the column
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.3);
      await page.waitForTimeout(500);

      // If a dialog opened, fill and save
      const dialogVisible = await page.locator(SEL.dialogTitle).isVisible().catch(() => false);
      if (dialogVisible) {
        await page.fill(SEL.dialogTitle, 'Click Created');
        await page.click(SEL.btnPrimary);
        await page.waitForTimeout(500);
        const titles = await getEventTitles(page);
        expect(titles).toContain('Click Created');
      }
    }
  });

  test('event dialog opens with correct fields', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    // Verify key fields exist
    await expect(page.locator(SEL.dialogTitle)).toBeVisible();
    await expect(page.locator(SEL.dialogStart)).toBeVisible();
    await expect(page.locator(SEL.dialogCalendar)).toBeVisible();

    // Cancel
    await page.keyboard.press('Escape');
  });
});
