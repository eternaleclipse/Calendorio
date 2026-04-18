/**
 * First-run data directory initialization.
 * Creates required directories and seeds data files that don't exist yet.
 * CommonJS — used by preload.js.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { getSeedFiles } = require('./consts');

/**
 * Ensure the data directory and its subdirectories exist, and seed any
 * missing data files with their default content.
 * @param {string} dataDir
 */
function initializeDataDir(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'deleted'), { recursive: true });

  for (const [file, content] of Object.entries(getSeedFiles())) {
    const filePath = path.join(dataDir, file);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, content, 'utf-8');
    }
  }
}

module.exports = { initializeDataDir };
