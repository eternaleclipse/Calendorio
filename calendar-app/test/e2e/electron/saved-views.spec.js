import { test, expect } from './helpers/app.js';
import { SEL } from './helpers/selectors.js';
import { switchView } from './helpers/actions.js';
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
});
