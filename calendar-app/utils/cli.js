/**
 * CLI mode handler for the Electron main process.
 *
 * Add new flags to CLI_COMMANDS; each maps to a named handler function.
 * If any flag was handled, the process exits after all handlers run.
 *
 * CommonJS — used by main.js.
 */

'use strict';

const path = require('path');
const { findConfigPath, loadConfig, resolveDataDir } = require('./config');
const { getSeedFiles } = require('./consts');

// ── Command handlers ──────────────────────────────────────────────────────────

function listFiles() {
  const configPath = findConfigPath();
  const config = loadConfig();
  const dataDir = resolveDataDir(config);
  console.log(`Config file:    ${configPath ?? '(none — using defaults)'}`);
  console.log(`Data directory: ${dataDir}`);
  for (const file of Object.keys(getSeedFiles())) {
    console.log(`  ${file}: ${path.join(dataDir, file)}`);
  }
}

// ── Dispatch table ────────────────────────────────────────────────────────────

const CLI_COMMANDS = {
  '--list-files': listFiles,
};

// ── Entry point ───────────────────────────────────────────────────────────────

/**
 * Handle CLI flags.  Call before app.whenReady().
 * Runs every matching handler, then exits if anything was handled.
 */
function handleCli() {
  let handled = false;
  for (const [flag, fn] of Object.entries(CLI_COMMANDS)) {
    if (process.argv.includes(flag)) {
      fn();
      handled = true;
    }
  }
  if (handled) process.exit(0);
}

module.exports = { handleCli };
