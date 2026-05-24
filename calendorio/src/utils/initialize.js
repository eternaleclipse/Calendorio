/**
 * First-run data directory initialization.
 * Creates required directories and seeds data files that don't exist yet.
 * ES module.
 */

import fs from 'fs';
import path from 'path';
import { getSeedFiles } from './consts.js';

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
