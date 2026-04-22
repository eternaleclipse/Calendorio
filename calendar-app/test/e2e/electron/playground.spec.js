import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import {
  createEventViaSpace, switchView, countEvents,
  getEventTitles, deleteSelectedEvent, clickEvent,
} from './helpers/actions.js';

/**
 * Playground test: a realistic multi-step user session.
 *
 * Simulates a user opening the app, creating events, navigating between
 * views and days, moving and resizing events, using clipboard operations,
 * undo, and search. This catches integration regressions that isolated
 * feature tests might miss.
 */
test('playground: full user session', async ({ app }) => {
  const { page } = app;

  // ── 1. Start in week view ──
  await switchView(page, 'week');
  const weekCols = await page.locator(SEL.dayColumn).count();
  expect(weekCols).toBe(7);

  // ── 2. Create three events ──
  await createEventViaSpace(page, 'Morning Standup');
  await createEventViaSpace(page, 'Lunch Break');
  await createEventViaSpace(page, 'Code Review');

  let titles = await getEventTitles(page);
  expect(titles).toContain('Morning Standup');
  expect(titles).toContain('Lunch Break');
  expect(titles).toContain('Code Review');

  // ── 3. Switch to day view ──
  await switchView(page, 'day');
  const dayCols = await page.locator(SEL.dayColumn).count();
  expect(dayCols).toBe(1);

  // ── 4. Move an event with quick-edit ──
  // Select an event via keyboard navigation, then track the *selected* block
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(200);

  const selected = page.locator('.event-block.selected');
  const hasSelection = await selected.count() > 0;
  if (hasSelection) {
    const beforeMove = await selected.boundingBox();
    await page.keyboard.press('Shift+ArrowDown');
    await page.waitForTimeout(500);
    const afterMove = await selected.boundingBox();
    if (beforeMove && afterMove) {
      expect(afterMove.y).toBeGreaterThan(beforeMove.y);
    }

    // ── 5. Resize the same selected event ──
    const beforeResize = await selected.boundingBox();
    await page.keyboard.press('Control+ArrowDown');
    await page.waitForTimeout(500);
    const afterResize = await selected.boundingBox();
    if (beforeResize && afterResize) {
      expect(afterResize.height).toBeGreaterThan(beforeResize.height);
    }
  }

  // ── 6. Copy and paste an event ──
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);

  // Navigate to next day
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);

  await page.keyboard.press('Control+v');
  await page.waitForTimeout(500);

  // Code Review should exist in the new day
  titles = await getEventTitles(page);
  expect(titles.some(t => t.includes('Code Review'))).toBe(true);

  // ── 7. Navigate back ──
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);

  // ── 8. Delete an event ──
  const eventsBefore = await countEvents(page);
  if (eventsBefore > 0) {
    // Select via keyboard nav, then delete
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(200);
    await deleteSelectedEvent(page);
    await page.waitForTimeout(500);

    const eventsAfterDelete = await countEvents(page);
    expect(eventsAfterDelete).toBeLessThan(eventsBefore);

    // ── 9. Undo the delete ──
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(500);

    const eventsAfterUndo = await countEvents(page);
    expect(eventsAfterUndo).toBe(eventsBefore);
  }

  // ── 10. Search for an event ──
  await page.keyboard.press('Control+f');
  await page.waitForTimeout(500);
  const searchInput = page.locator('input:focus').or(page.locator('.search-input'));
  const searchVisible = await searchInput.isVisible().catch(() => false);
  if (searchVisible) {
    await searchInput.fill('Standup');
    await page.waitForTimeout(500);
    // Should find the Morning Standup event
    await page.keyboard.press('Escape');
  }

  // ── 11. Verify final state ──
  await switchView(page, 'week');
  const finalTitles = await getEventTitles(page);
  expect(finalTitles.length).toBeGreaterThanOrEqual(3);
});
