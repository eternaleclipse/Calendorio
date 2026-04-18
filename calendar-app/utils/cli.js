/**
 * CLI mode handler for the Electron main process.
 *
 * When invoked with --list-files, prints the config file path, the data
 * directory, and the path of each data file, then exits.  Returns false if no
 * CLI flag was found (normal app startup should continue).
 *
 * CommonJS — used by main.js.
 */

'use strict';

const path = require('path');
const { findConfigPath, loadConfig, resolveDataDir } = require('./config');
const { getSeedFiles } = require('./consts');

/**
 * Handle CLI flags.  Call before app.whenReady().
 * @returns {boolean} true if a CLI command was handled (app should not start)
 */
function handleCli() {
  if (!process.argv.includes('--list-files')) return false;

  const configPath = findConfigPath();
  const config = loadConfig();
  const dataDir = resolveDataDir(config);

  console.log(`Config file:    ${configPath ?? '(none — using defaults)'}`);
  console.log(`Data directory: ${dataDir}`);
  for (const file of Object.keys(getSeedFiles())) {
    console.log(`  ${file}: ${path.join(dataDir, file)}`);
  }
  process.exit(0);
  return true; // unreachable, satisfies the return type contract
}

module.exports = { handleCli };
