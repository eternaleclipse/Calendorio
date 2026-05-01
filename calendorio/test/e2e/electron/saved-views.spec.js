import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { switchView, createEventViaSpace } from './helpers/actions.js';
import fs from 'fs';
import path from 'path';

test.describe('Saved Views', () => {
  test('settings file is updated when view changes', async ({ app }) => {
    const { page, dataDir } = app;

    // Switch to day view
    await switchView(page, 'day');
    await page.waitForTimeout(500);

    // Verify the settings file exists and is valid JSON
    const settingsPath = path.join(dataDir, 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    expect(settings).toBeDefined();
    expect(settings.version).toBeDefined();
  });

  test('save view via star dropdown captures visibility', async ({ app }) => {
    const { page, dataDir } = app;

    // Start in week view
    await switchView(page, 'week');

    // Open star dropdown and save
    await page.click(SEL.savedViewsTrigger);
    await page.waitForSelector('.saved-views-panel.open', { timeout: 3000 });
    await page.click('.saved-views-save');

    // Type name and save
    await page.waitForSelector('.saved-views-name-input', { timeout: 3000 });
    await page.fill('.saved-views-name-input', 'My Week');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Verify settings file
    const settingsPath = path.join(dataDir, 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const saved = settings.saved_views;
    expect(saved).toBeDefined();
    expect(saved.length).toBe(1);
    expect(saved[0].name).toBe('My Week');
    expect(saved[0].view_type).toBe('week');
    expect(Array.isArray(saved[0].visibleCalendars)).toBe(true);
    expect(Array.isArray(saved[0].hiddenCalendars)).toBe(true);
  });

  test('apply saved view restores view type', async ({ app }) => {
    const { page, dataDir } = app;

    // Save a week view
    await switchView(page, 'week');
    await page.click(SEL.savedViewsTrigger);
    await page.waitForSelector('.saved-views-panel.open', { timeout: 3000 });
    await page.click('.saved-views-save');
    await page.waitForSelector('.saved-views-name-input', { timeout: 3000 });
    await page.fill('.saved-views-name-input', 'Saved Week');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Switch to day view
    await switchView(page, 'day');
    const dayColumns = await page.locator(SEL.dayColumn).count();
    expect(dayColumns).toBe(1);

    // Apply saved view — panel is still open after save, so re-open if needed
    const panelOpen = await page.locator('.saved-views-panel.open').count();
    if (!panelOpen) {
      await page.click(SEL.savedViewsTrigger);
      await page.waitForSelector('.saved-views-panel.open', { timeout: 3000 });
    }
    await page.click('.saved-views-item-name');
    await page.waitForTimeout(500);

    // Should be back to week view (7 columns)
    const weekColumns = await page.locator(SEL.dayColumn).count();
    expect(weekColumns).toBe(7);
  });
});

test.describe('View Switcher', () => {
  test('Ctrl+Alt+P opens view switcher', async ({ app }) => {
    const { page } = app;

    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    const overlay = page.locator(SEL.paletteOverlay);
    await expect(overlay).toBeVisible();

    await page.keyboard.press('Escape');
  });

  test('view switcher shows default views', async ({ app }) => {
    const { page } = app;

    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    const items = page.locator(SEL.paletteItem);
    const count = await items.count();
    // 4 default views + "Save current" = at least 5
    expect(count).toBeGreaterThanOrEqual(5);

    // Check that default views are present
    const text = await page.locator('.palette-list').textContent();
    expect(text).toContain('Day view');
    expect(text).toContain('Week view');
    expect(text).toContain('Month view');
    expect(text).toContain('Save current');

    await page.keyboard.press('Escape');
  });

  test('view switcher shows saved views', async ({ app }) => {
    const { page } = app;

    // Save a view first
    await switchView(page, 'week');
    await page.click(SEL.savedViewsTrigger);
    await page.waitForSelector('.saved-views-panel.open', { timeout: 3000 });
    await page.click('.saved-views-save');
    await page.waitForSelector('.saved-views-name-input', { timeout: 3000 });
    await page.fill('.saved-views-name-input', 'Test View');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Open view switcher
    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    const text = await page.locator('.palette-list').textContent();
    expect(text).toContain('Test View');

    await page.keyboard.press('Escape');
  });

  test('fuzzy search filters view list', async ({ app }) => {
    const { page } = app;

    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    // Type "day" to filter
    await page.keyboard.type('day');
    await page.waitForTimeout(300);

    const items = page.locator(SEL.paletteItem);
    const count = await items.count();
    // Should have fewer items than before (filtered) + the save option
    expect(count).toBeGreaterThanOrEqual(1);

    // "Day view" and/or "N-Day view" should be in results
    const text = await page.locator('.palette-list').textContent();
    expect(text.toLowerCase()).toContain('day');

    await page.keyboard.press('Escape');
  });

  test('selecting a view switches to it', async ({ app }) => {
    const { page } = app;

    // Start in week view
    await switchView(page, 'week');

    // Open switcher and select Day view
    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    await page.keyboard.type('day view');
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Should be in day view (1 column)
    const cols = await page.locator(SEL.dayColumn).count();
    expect(cols).toBe(1);
  });

  test('save from switcher creates new view', async ({ app }) => {
    const { page, dataDir } = app;

    // Open switcher via view.save-current action (no default shortcut, use palette)
    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    // Click "Save current" option (last item)
    const saveItem = page.locator('.palette-item').last();
    await saveItem.click();
    await page.waitForTimeout(300);

    // Type a name and save
    await page.keyboard.type('Switcher View');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Verify in settings
    const settingsPath = path.join(dataDir, 'settings.json');
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const saved = settings.saved_views ?? [];
    expect(saved.some(v => v.name === 'Switcher View')).toBe(true);
  });

  test('Delete key on default view shows toast, does not delete', async ({ app }) => {
    const { page } = app;

    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    // First item is "Day view" (default, not deletable)
    await page.keyboard.press('Delete');
    await page.waitForTimeout(300);

    // Toast should appear
    await expect(page.locator(SEL.toast)).toBeVisible();

    // Switcher should still be open
    await expect(page.locator(SEL.paletteOverlay)).toBeVisible();

    await page.keyboard.press('Escape');
  });

  test('Delete key removes saved view from switcher', async ({ app }) => {
    const { page, dataDir } = app;

    // Disable confirmation for this test
    const settingsPath = path.join(dataDir, 'settings.json');
    const settingsBefore = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    settingsBefore.confirm_delete_custom_view = false;
    fs.writeFileSync(settingsPath, JSON.stringify(settingsBefore, null, 2));
    // Reload settings
    await page.keyboard.press('r');
    await page.waitForTimeout(500);

    // Save a view first
    await switchView(page, 'week');
    await page.click(SEL.savedViewsTrigger);
    await page.waitForSelector('.saved-views-panel.open', { timeout: 3000 });
    await page.click('.saved-views-save');
    await page.waitForSelector('.saved-views-name-input', { timeout: 3000 });
    await page.fill('.saved-views-name-input', 'Delete Me');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    // Open switcher, navigate to the saved view (after 4 default views)
    await page.keyboard.press('Control+Alt+p');
    await page.waitForSelector(SEL.paletteOverlay, { timeout: 3000 });

    // Arrow down past the 4 default views to reach "Delete Me"
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowDown');
    }
    await page.waitForTimeout(200);

    // Press Delete
    await page.keyboard.press('Delete');
    await page.waitForTimeout(500);

    // View should be removed from settings
    const settingsAfter = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
    const saved = settingsAfter.saved_views ?? [];
    expect(saved.some(v => v.name === 'Delete Me')).toBe(false);

    await page.keyboard.press('Escape');
  });
});
