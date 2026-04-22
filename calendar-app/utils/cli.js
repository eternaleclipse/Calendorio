/**
 * CLI mode handler for the Electron main process.
 *
 * Add new flags to CLI_COMMANDS; each maps to a named handler function.
 * If any flag was handled, the process exits after all handlers run.
 *
 * ES module.
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { findConfigPath, loadConfig, resolveDataDir, expandTilde } from './config.js';
import { getSeedFiles, APP_VERSION } from './consts.js';
import { readFile } from './file-ops.js';
import { getExtensionUrls } from './extensions-loader.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// ── Command handlers ──────────────────────────────────────────────────────────

function showHelp() {
  console.log(`Calendorio v${APP_VERSION} — keyboard-first calendar`);
  console.log('');
  console.log('Usage: npm start [-- <flags>]');
  console.log('');
  console.log('Flags:');
  console.log('  --help, -h           Show this help message');
  console.log('  --list-files         Show config and data file paths');
  console.log('  --list-extensions    Show extensions in load order');
}

function listFiles() {
  const configPath = findConfigPath();
  const config = loadConfig();
  const dataDir = resolveDataDir(config);

  const files = Object.keys(getSeedFiles());
  const maxLen = Math.max('Config file'.length, 'Data directory'.length, ...files.map(f => f.length));
  const indent = '  ';
  const pad = (s) => s.padEnd(maxLen);

  console.log(`${'Config file'.padEnd(maxLen + indent.length)}  ${configPath ?? '(none — using defaults)'}`);
  console.log(`${'Data directory'.padEnd(maxLen + indent.length)}  ${dataDir}`);
  for (const file of files) {
    console.log(`${indent}${pad(file)}  ${path.join(dataDir, file)}`);
  }
}

function listExtensions() {
  const config = loadConfig();
  const dataDir = resolveDataDir(config);
  const appDir = path.dirname(__dirname);

  let userExtDir = '';
  try {
    const raw = readFile(dataDir, 'settings.json');
    if (raw) userExtDir = expandTilde(JSON.parse(raw).user_extensions_dir || '');
  } catch { /* ignore */ }

  const extensions = getExtensionUrls(dataDir, appDir, userExtDir);
  const isUserEntry = e => e.startsWith('./') || e.startsWith('../') || path.isAbsolute(e);
  const builtInCount = extensions.filter(x => !isUserEntry(x.entry)).length;
  const userCount = extensions.length - builtInCount;

  const counts = [];
  if (builtInCount) counts.push(`${builtInCount} built-in`);
  if (userCount) counts.push(`${userCount} user`);
  console.log(`Extensions (${counts.join(', ') || 'none'})`);

  if (!extensions.length) return;

  const maxLen = Math.max(...extensions.map(x => x.entry.length));
  for (const { entry } of extensions) {
    const tag = isUserEntry(entry) ? 'user' : 'built-in';
    console.log(`  ${entry.padEnd(maxLen)}  ${tag}`);
  }
}

// ── Dispatch table ────────────────────────────────────────────────────────────

const CLI_COMMANDS = {
  '--help':             showHelp,
  '-h':                 showHelp,
  '--list-files':       listFiles,
  '--list-extensions':  listExtensions,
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
