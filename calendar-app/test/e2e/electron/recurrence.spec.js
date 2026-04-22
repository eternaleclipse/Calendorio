import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { switchView } from './helpers/actions.js';

test.describe('Recurrence', () => {
  test('create a daily recurring event', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'week');

    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.fill(SEL.dialogTitle, 'Daily Standup');
    await page.selectOption(SEL.dialogRecurType, 'daily');
    await page.waitForTimeout(200);

    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);

    // In week view, a daily recurring event should appear on multiple days
    const titles = await page.locator(SEL.eventBlockTitle).allTextContents();
    const standups = titles.filter(t => t.includes('Daily Standup'));
    expect(standups.length).toBeGreaterThan(1);
  });

  test('recurring event with placeholder %d shows incrementing numbers', async ({ app }) => {
    const { page } = app;
    await switchView(page, 'week');

    await page.keyboard.press('Space');
    await page.waitForSelector(SEL.dialogTitle, { timeout: 5000 });

    await page.fill(SEL.dialogTitle, 'Lesson %d');
    await page.selectOption(SEL.dialogRecurType, 'daily');
    await page.waitForTimeout(200);

    await page.click(SEL.btnPrimary);
    await page.waitForTimeout(500);

    const titles = await page.locator(SEL.eventBlockTitle).allTextContents();
    const lessons = titles.filter(t => t.startsWith('Lesson '));
    // Should have incrementing numbers
    expect(lessons.length).toBeGreaterThan(1);
    expect(lessons).toContain('Lesson 1');
    expect(lessons).toContain('Lesson 2');
  });
});
