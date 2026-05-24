/**
 * CLI mode handler for the Electron main process.
 *
 * Add new flags to CLI_COMMANDS; each maps to a named handler function.
 * If any flag was handled, the process exits after all handlers run.
 *
 * ES module.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { findConfigPath, loadConfig, resolveDataDir } from '../utils/config.js';
import { getSeedFiles, APP_VERSION, createEvent, DEFINED_BY } from '../utils/consts.js';
import { readFileAtomic } from '../utils/file-ops.js';
import { getExtensionUrls } from '../utils/extensions-loader.js';
import { icsToEvents } from '../frontend/js/extensions/ical/parser.js';
import { generateICS } from '../frontend/js/extensions/ical/generator.js';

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
  console.log('  --import FILE.ics    Import events from an .ics file');
  console.log('  --export FILE.ics    Export all events to an .ics file');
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

  const extensions = getExtensionUrls(dataDir, appDir);
  const isUserEntry = e => e.startsWith('./') || e.startsWith('../') || path.isAbsolute(e);
  const builtIn = extensions.filter(x => !isUserEntry(x.entry));
  const user = extensions.filter(x => isUserEntry(x.entry));

  console.log(`Built-in (${builtIn.length}):`);
  for (const { entry } of builtIn) console.log(`  ${entry}`);

  if (user.length) {
    console.log(`\nUser (${user.length}):`);
    for (const { entry } of user) console.log(`  ${entry}`);
  }
}

// ── iCal import/export ───────────────────────────────────────────────────────

function importICS() {
  const idx = process.argv.indexOf('--import');
  const filePath = process.argv[idx + 1];
  if (!filePath) { console.error('Usage: --import FILE.ics'); process.exit(1); }

  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) { console.error(`File not found: ${resolved}`); process.exit(1); }

  const config = loadConfig();
  const dataDir = resolveDataDir(config);
  const eventsPath = 'events.json';
  const raw = readFileAtomic(dataDir, eventsPath);
  const data = raw ? JSON.parse(raw) : { events: [], version: 1 };

  const icsText = fs.readFileSync(resolved, 'utf-8');
  const events = icsToEvents(icsText, { createEvent, DEFINED_BY });
  data.events.push(...events);

  const fullPath = path.join(dataDir, eventsPath);
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`Imported ${events.length} event(s) from ${filePath}`);
}

function exportICS() {
  const idx = process.argv.indexOf('--export');
  const filePath = process.argv[idx + 1];
  if (!filePath) { console.error('Usage: --export FILE.ics'); process.exit(1); }

  const config = loadConfig();
  const dataDir = resolveDataDir(config);
  const raw = readFileAtomic(dataDir, 'events.json');
  if (!raw) { console.error(`Cannot read ${path.join(dataDir, 'events.json')}`); process.exit(1); }
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error(`events.json is not valid JSON: ${e.message}`); process.exit(1); }

  const icsText = generateICS(data.events);
  fs.writeFileSync(path.resolve(filePath), icsText, 'utf-8');
  console.log(`Exported ${data.events.length} event(s) to ${filePath}`);
}

// ── Dispatch table ────────────────────────────────────────────────────────────

const CLI_COMMANDS = {
  '--help':             showHelp,
  '-h':                 showHelp,
  '--list-files':       listFiles,
  '--list-extensions':  listExtensions,
  '--import':           importICS,
  '--export':           exportICS,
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
