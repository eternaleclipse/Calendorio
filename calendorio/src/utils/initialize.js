/**
 * Runtime initialization for Node.js entry points.
 *
 * Hosts the unified `initRuntime()` orchestrator used by browser-mode and
 * Electron preload, plus the data-directory creation/seeding routine.
 *
 * ES module.
 */

import fs from 'fs';
import path from 'path';
import { getSeedFiles } from './consts.js';
import { initConfig, resolveDataDir } from './config.js';
import { initLog } from './log-ops.js';

/**
 * Ensure the data directory and its subdirectories exist, and seed any
 * missing data files with their default content.
 * @param {string} dataDir
 */
export function initializeDataDir(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'deleted'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'logs'), { recursive: true });

  for (const [file, content] of Object.entries(getSeedFiles())) {
    const filePath = path.join(dataDir, file);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, content, 'utf-8');
    }
  }
}

/**
 * Full runtime initialization for the Node-side entry points (browser-mode
 * server, Electron preload).
 *
 * Loads config, resolves the data directory, ensures it exists with all seed
 * files, and initializes the log file.
 *
 * Must be called once per Node process — module-level state in config.js and
 * log-ops.js is per-process, so each entry point (main, preload, browser
 * server) needs its own initRuntime() call.
 *
 * @returns {{ config: Object, dataDir: string }}
 */
export function initRuntime() {
  const config = initConfig();
  const dataDir = resolveDataDir(config);
  initializeDataDir(dataDir);
  initLog(dataDir);
  return { config, dataDir };
}
