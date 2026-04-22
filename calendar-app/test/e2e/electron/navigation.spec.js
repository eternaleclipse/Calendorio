import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { switchView, gotoDate } from './helpers/actions.js';

test.describe('Navigation', () => {
  test('switch to day view with "d" key', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    // Day view shows a single day column
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(1);
  });

  test('switch to week view with "w" key', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'week');
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(7);
  });

  test('switch to n-day view with "3" key', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'nday');
    const cols = await page.locator(SEL.dayColumn).count();
    // Default nday_count is 5 (from INITIAL_DATA in consts.js)
    expect(cols).toBe(5);
  });

  test('switch to month view with "m" key', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'month');
    // Month view has a different structure (no day-column)
    await expect(page.locator(SEL.calendarContainer)).toBeVisible();
  });

  test('navigate forward/backward with arrow keys in day view', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');

    // Get initial date from header
    const initialText = await page.locator('.date-display').textContent();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    const nextText = await page.locator('.date-display').textContent();
    expect(nextText).not.toBe(initialText);

    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);
    const backText = await page.locator('.date-display').textContent();
    expect(backText).toBe(initialText);
  });

  test('Ctrl+G opens goto date dialog', async ({ app }) => {
    const { page } = app;
    await page.keyboard.press('Control+g');
    // Should open a dialog/input for entering a date
    await expect(page.locator(SEL.modal).or(page.locator('input:focus'))).toBeVisible({ timeout: 3000 });
    await page.keyboard.press('Escape');
  });

  test('Today button navigates to current date', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    // Navigate away from today
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);

    // Click Today
    await page.click('button:has-text("Today")');
    await page.waitForTimeout(300);
    // Today header should be visible
    await expect(page.locator(SEL.dayHeaderToday).or(page.locator('.day-header.current-day'))).toBeVisible();
  });
});
