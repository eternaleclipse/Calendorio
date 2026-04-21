/**
 * CLI mode handler for the Electron main process.
 *
 * Add new flags to CLI_COMMANDS; each maps to a named handler function.
 * If any flag was handled, the process exits after all handlers run.
 *
 * ES module.
 */

import path from 'path';
import { findConfigPath, loadConfig, resolveDataDir } from './config.js';
import { getSeedFiles, APP_VERSION } from './consts.js';

// ── Command handlers ──────────────────────────────────────────────────────────

function showHelp() {
  console.log(`Calendorio v${APP_VERSION} — keyboard-first calendar`);
  console.log('');
  console.log('Usage: npm start [-- <flags>]');
  console.log('');
  console.log('Flags:');
  console.log('  --help, -h       Show this help message');
  console.log('  --list-files     Show config and data file paths');
}

function listFiles() {
  const configPath = findConfigPath();
  const config = loadConfig();
  const dataDir = resolveDataDir(config);

  const files = Object.keys(getSeedFiles());
  const maxLen = Math.max('Config file'.length, 'Data directory'.length, ...files.map(f => f.length));
  const pad = (s) => s.padEnd(maxLen);

  console.log(`${pad('Config file')}  ${configPath ?? '(none — using defaults)'}`);
  console.log(`${pad('Data directory')}  ${dataDir}`);
  for (const file of files) {
    console.log(`  ${pad(file)}  ${path.join(dataDir, file)}`);
  }
}

// ── Dispatch table ────────────────────────────────────────────────────────────

const CLI_COMMANDS = {
  '--help':       showHelp,
  '-h':           showHelp,
  '--list-files': listFiles,
};

// ── Entry point ───────────────────────────────────────────────────────────────

/**
 * Handle CLI flags.  Call before app.whenReady().
 * Runs every matching handler, then exits if anything was handled.
 */
export function handleCli() {
  let handled = false;
  for (const [flag, fn] of Object.entries(CLI_COMMANDS)) {
    if (process.argv.includes(flag)) {
      fn();
      handled = true;
    }
  }
  if (handled) process.exit(0);
}
