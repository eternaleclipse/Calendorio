/**
 * Reusable interaction sequences for Playwright Electron tests.
 * Each function takes a Playwright `page` and performs a common user action.
 */

import { SEL } from './selectors.js';

/**
 * Click on an event block by title text.
 *
 * Event blocks have 12px resize handles overlaying the top and bottom edges.
 * Rather than calculating coordinates to dodge them (fragile, coupled to CSS),
 * we dispatch a synthetic click event directly on the .event-block element.
 * This bypasses the pointer-event interception entirely.
 *
 * For right-click (context menu), we still need real mouse coordinates since
 * the context menu positions itself at the click point.
 */
export async function clickEvent(page, title, opts = {}) {
  const locator = page.locator(`${SEL.eventBlock}:has-text("${title}")`);

  if (opts.button === 'right') {
    // Right-click needs real coordinates for menu positioning
    const box = await locator.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    }
  } else if (opts.modifiers) {
    // Dispatch a click with modifier flags (e.g. Ctrl+click for multi-select)
    const ctrlKey = opts.modifiers.includes('Control');
    const metaKey = opts.modifiers.includes('Meta');
    const shiftKey = opts.modifiers.includes('Shift');
    const altKey = opts.modifiers.includes('Alt');
    await locator.dispatchEvent('click', { ctrlKey, metaKey, shiftKey, altKey });
  } else {
    await locator.dispatchEvent('click');
  }
  await page.waitForTimeout(200);
}

/**
 * Create an event by pressing Space, filling the title, and saving.
 */
export async function createEventViaSpace(page, title = 'Test Event') {
  await page.keyboard.press('Space');
  await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });
  await page.fill(SEL.dialogTitle, title);
  await page.click(SEL.btnPrimary);
  await page.locator(SEL.modalOverlay).waitFor({ state: 'hidden', timeout: 5000 });
  await page.evaluate(() => document.activeElement?.blur?.());
}

/**
 * Open the event dialog for the currently selected event by pressing Enter.
 */
export async function openSelectedEventDialog(page) {
  await page.keyboard.press('Enter');
  await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });
}

/**
 * Navigate to a specific date using Ctrl+G (goto date dialog).
 */
export async function gotoDate(page, dateStr) {
  await page.keyboard.press('Control+g');
  await page.waitForSelector('.palette-overlay', { timeout: 3000 });
  await page.keyboard.type(dateStr);
  await page.keyboard.press('Enter');
  // Wait for palette to close
  await page.locator('.palette-overlay').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
}

/**
 * Switch to a specific view using keyboard shortcuts.
 * Waits for the view to actually render by checking the date-display updates.
 */
export async function switchView(page, view) {
  const keys = { day: 'd', nday: '3', week: 'w', month: 'm' };
  const key = keys[view];
  if (!key) throw new Error(`Unknown view: ${view}`);
  const dateBefore = await page.locator('.date-display').textContent().catch(() => '');
  await page.keyboard.press(key);
  // Wait for either the date display to change or a short timeout
  // (same-view press won't change the text, so we can't wait forever)
  await page.waitForFunction(
    (prev) => document.querySelector('.date-display')?.textContent !== prev,
    dateBefore,
    { timeout: 2000 },
  ).catch(() => {});
  // Small settle time for DOM render
  await page.waitForTimeout(200);
}

/**
 * Delete the currently selected event.
 * Waits for the event count to decrease or a toast to appear.
 */
export async function deleteSelectedEvent(page) {
  const before = await page.locator(SEL.eventBlock).count();
  await page.keyboard.press('Delete');
  // Wait for event count to drop or toast to appear (confirming deletion)
  await page.waitForFunction(
    (prevCount) => document.querySelectorAll('.event-block').length < prevCount,
    before,
    { timeout: 3000 },
  ).catch(() => {});
}

/**
 * Open the command palette with Ctrl+Shift+P.
 */
export async function openCommandPalette(page) {
  await page.keyboard.press('Control+Shift+p');
  await page.waitForSelector('.palette-overlay', { timeout: 3000 });
}

/**
 * Open settings with Ctrl+Comma.
 */
export async function openSettings(page) {
  await page.keyboard.press('Control+,');
  await page.locator(SEL.modalOverlay + ':not(.hidden)').waitFor({ timeout: 3000 });
}

/**
 * Close any open modal by pressing Escape.
 */
export async function closeModal(page) {
  await page.keyboard.press('Escape');
  await page.locator(SEL.modalOverlay).waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
}

/**
 * Count visible event blocks in the current view.
 */
export async function countEvents(page) {
  return page.locator(SEL.eventBlock).count();
}

/**
 * Get all visible event titles in the current view.
 */
export async function getEventTitles(page) {
  return page.locator(SEL.eventBlockTitle).allTextContents();
}

/**
 * Wait for the app to be fully loaded and idle.
 */
export async function waitForAppReady(page) {
  await page.waitForSelector('#calendar-container', { timeout: 10_000 });
  await page.waitForSelector('.undo-btn', { timeout: 10_000 });
}
