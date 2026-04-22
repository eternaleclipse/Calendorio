import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e/electron',
  testMatch: '**/*.spec.js',
  timeout: 30_000,
  retries: 0,
  workers: 1,  // Electron tests must run serially (one app instance at a time)
  use: {
    trace: 'retain-on-failure',
  },
});
