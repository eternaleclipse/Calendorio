/**
 * Helper for starting and stopping the Calendorio HTTP server
 * with an isolated data directory for e2e tests.
 */

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const APP_DIR = path.resolve(__dirname, '..', '..', '..', '..');
const SEED_DIR = path.resolve(__dirname, '..', '..', '..', 'fixtures', 'seed-data');

/**
 * Start the server on the given port with an isolated data directory.
 * Resolves when the server prints its "Server:" ready line.
 *
 * @param {number} [port=13579]
 * @returns {Promise<{proc, dataDir, port, baseUrl}>}
 */
export async function startServer(port = 13579) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendorio-browser-e2e-'));
  fs.cpSync(SEED_DIR, dataDir, { recursive: true });

  const proc = spawn('node', ['browser/main.js', '--port', String(port), '--headless'], {
    cwd: APP_DIR,
    env: { ...process.env, CALENDAR_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // Wait for the "Server:" line in stdout
  await new Promise((resolve, reject) => {
    let output = '';
    const onData = (chunk) => {
      output += chunk.toString();
      if (output.includes('Server:')) {
        proc.stdout.off('data', onData);
        resolve();
      }
    };
    proc.stdout.on('data', onData);
    proc.on('error', reject);
    proc.on('exit', (code) => {
      if (!output.includes('Server:')) {
        reject(new Error(`Server exited with code ${code} before ready. Output: ${output}`));
      }
    });
    setTimeout(() => reject(new Error('Server start timeout (10s)')), 10_000);
  });

  return {
    proc,
    dataDir,
    port,
    baseUrl: `http://127.0.0.1:${port}`,
  };
}

/**
 * Stop the server and clean up its data directory.
 */
export function stopServer({ proc, dataDir }) {
  proc.kill();
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup
  }
}
