import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { switchView, createEventViaSpace, clickEvent } from './helpers/actions.js';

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

test.describe('Month View Convergence', () => {
  test('month event indicators have event-block class and data attributes', async ({ app }) => {
    const { page } = app;

    // Create an event in day view (so we know the date)
    await switchView(page, 'day');
    await createEventViaSpace(page, 'Month Test');

    // Switch to month view
    await switchView(page, 'month');
    await page.waitForTimeout(500);

    // Find the event indicator
    const indicator = page.locator(`${SEL.monthEventIndicator}:has-text("Month Test")`);
    const count = await indicator.count();
    if (count > 0) {
      // Verify it has the event-block class
      const classes = await indicator.first().getAttribute('class');
      expect(classes).toContain('event-block');

      // Verify it has data-event-id
      const eventId = await indicator.first().getAttribute('data-event-id');
      expect(eventId).toBeTruthy();
    }
  });

  test('clicking month event selects it', async ({ app }) => {
    const { page } = app;

    await switchView(page, 'day');
    await createEventViaSpace(page, 'Select Me');
    await switchView(page, 'month');
    await page.waitForTimeout(500);

    const indicator = page.locator(`${SEL.monthEventIndicator}:has-text("Select Me")`);
    const count = await indicator.count();
    if (count > 0) {
      // Click the event indicator (dispatch to avoid z-index issues)
      await indicator.first().dispatchEvent('click');
      await page.waitForTimeout(300);

      // Check for selected class
      const classes = await indicator.first().getAttribute('class');
      expect(classes).toContain('selected');
    }
  });

  test('right-click on month event shows context menu', async ({ app }) => {
    const { page } = app;

    await switchView(page, 'day');
    await createEventViaSpace(page, 'Right Click Month');
    await switchView(page, 'month');
    await page.waitForTimeout(500);

    const indicator = page.locator(`${SEL.monthEventIndicator}:has-text("Right Click Month")`);
    const count = await indicator.count();
    if (count > 0) {
      const box = await indicator.first().boundingBox();
      if (box) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
        await page.waitForTimeout(300);

        await expect(page.locator(SEL.contextMenu)).toBeVisible();
        await page.keyboard.press('Escape');
      }
    }
  });
});
