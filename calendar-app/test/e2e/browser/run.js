#!/usr/bin/env node

/**
 * Runner for browser e2e tests.
 *
 * Uses Node's built-in test runner (node:test) to execute Selenium specs.
 * Geckodriver must be available (installed via npm as a devDependency).
 *
 * Usage:
 *   node test/e2e/browser/run.js
 *   CALENDORIO_E2E_GUI=1 node test/e2e/browser/run.js   # visible Firefox
 */

import { run } from 'node:test';
import { spec } from 'node:test/reporters';
import { fileURLToPath } from 'url';
import path from 'path';
import process from 'process';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const specFiles = [
  path.join(__dirname, 'server-api.spec.js'),
  path.join(__dirname, 'core-interactions.spec.js'),
  path.join(__dirname, 'sse-watcher.spec.js'),
];

const stream = run({
  files: specFiles,
  concurrency: 1, // run specs sequentially (shared server + driver)
  timeout: 60_000,
});

stream.compose(spec).pipe(process.stdout);

stream.on('test:fail', () => {
  process.exitCode = 1;
});
