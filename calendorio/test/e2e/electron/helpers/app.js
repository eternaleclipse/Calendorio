/**
 * Playwright fixture for launching the Calendorio Electron app.
 *
 * Each test gets a fresh app instance with an isolated data directory.
 * Seed data from test/fixtures/seed-data/ is copied in so every test
 * starts from a known clean state.
 *
 * Usage in spec files:
 *   import { test, expect } from './helpers/app.js';
 *   test('example', async ({ app }) => {
 *     const { page } = app;
 *     await page.keyboard.press('d');
 *   });
 */

import { test as base, _electron, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const APP_DIR = path.resolve(__dirname, '..', '..', '..', '..');
const SEED_DIR = path.resolve(__dirname, '..', '..', '..', 'fixtures', 'seed-data');

export { expect };

export const test = base.extend({
  app: async ({}, use) => {
    // Create isolated data directory
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendorio-e2e-'));
    fs.cpSync(SEED_DIR, dataDir, { recursive: true });

    const electronApp = await _electron.launch({
      args: [path.join(APP_DIR, 'src', 'electron', 'main.js')],
      env: {
        ...process.env,
        CALENDAR_DATA_DIR: dataDir,
      },
    });

    const page = await electronApp.firstWindow();

    // Wait for the app to fully initialize:
    // 1. Calendar container renders
    await page.waitForSelector('#calendar-container', { timeout: 10_000 });
    // 2. Extensions finish loading (undo extension adds .undo-btn to header)
    await page.waitForSelector('.undo-btn', { timeout: 10_000 });

    await use({ electronApp, page, dataDir });

    await electronApp.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  },
});
