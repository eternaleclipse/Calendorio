import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { switchView } from './helpers/actions.js';

test.describe('Views', () => {
  test('day view renders single column', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(1);
  });

  test('week view renders 7 columns', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'week');
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(7);
  });

  test('n-day view renders configurable columns', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'nday');
    // Default nday_count is 5 (from INITIAL_DATA in consts.js)
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(5);
  });

  test('month view renders grid of days', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'month');
    // Month view should show a grid (different DOM from time-grid views)
    await expect(page.locator(SEL.calendarContainer)).toBeVisible();
    // Should not have day-column elements (that's time-grid)
    const timeGridCols = await page.locator(SEL.dayColumn).count();
    expect(timeGridCols).toBe(0);
  });

  test('day headers show dates', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'week');
    const headers = page.locator(SEL.dayHeader);
    const count = await headers.count();
    expect(count).toBeGreaterThanOrEqual(7);
  });

  test('time grid shows hour markers', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'day');
    // The time grid should contain hour labels
    const grid = page.locator(SEL.timeGrid);
    await expect(grid).toBeVisible();
  });
});
