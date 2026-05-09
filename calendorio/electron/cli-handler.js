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
import { readFile } from '../utils/file-ops.js';
import { getExtensionUrls } from '../utils/extensions-loader.js';
import { parseICS, parseRRule, parseDuration, parseTrigger, parseDTValue } from '../frontend/js/extensions/ical_parser.js';
import { generateICS } from '../frontend/js/extensions/ical_generator.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

/** True when `--debug` was passed on the command line. Session-only override. */
export const debugMode = process.argv.includes('--debug');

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
  console.log('  --debug              Start with log level set to debug (session only)');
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

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function importICS() {
  const idx = process.argv.indexOf('--import');
  const filePath = process.argv[idx + 1];
  if (!filePath) { console.error('Usage: --import FILE.ics'); process.exit(1); }

  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) { console.error(`File not found: ${resolved}`); process.exit(1); }

  const config = loadConfig();
  const dataDir = resolveDataDir(config);
  const eventsPath = 'events.json';
  const raw = readFile(dataDir, eventsPath);
  const data = raw ? JSON.parse(raw) : { events: [], version: 1 };

  const icsText = fs.readFileSync(resolved, 'utf-8');
  const parsed = parseICS(icsText);
  let count = 0;

  for (const p of parsed) {
    if (!p.dtstart) continue;
    const dt = parseDTValue(p.dtstart.value, p.dtstart.params);
    const event = createEvent({
      title: p.summary || '',
      description: p.description || '',
      all_day: dt.allDay,
      start: dt.isoString,
      location: p.location || null,
      web_link: p.url || null,
    });

    if (p.dtend) {
      const endDt = parseDTValue(p.dtend.value, p.dtend.params);
      event.end = endDt.isoString;
      event.duration_minutes = Math.round((new Date(event.end) - new Date(event.start)) / 60000);
      event.defined_by = DEFINED_BY.START_END;
    } else if (p.duration) {
      event.duration_minutes = parseDuration(p.duration);
      event.end = toLocalISO(new Date(new Date(event.start).getTime() + event.duration_minutes * 60000));
    } else {
      event.duration_minutes = dt.allDay ? 1440 : 60;
      event.end = toLocalISO(new Date(new Date(event.start).getTime() + event.duration_minutes * 60000));
    }

    if (p.rrule) {
      event.recurrence = parseRRule(p.rrule);
      if (p.exdates.length) event.recurrence.exceptions = p.exdates;
    }
    if (p.valarms.length > 0) {
      event.reminders = p.valarms.map(a => parseTrigger(a.trigger));
    }

    data.events.push(event);
    count++;
  }

  const fullPath = path.join(dataDir, eventsPath);
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`Imported ${count} event(s) from ${filePath}`);
}

function exportICS() {
  const idx = process.argv.indexOf('--export');
  const filePath = process.argv[idx + 1];
  if (!filePath) { console.error('Usage: --export FILE.ics'); process.exit(1); }

  const config = loadConfig();
  const dataDir = resolveDataDir(config);
  const raw = readFile(dataDir, 'events.json');
  const data = raw ? JSON.parse(raw) : { events: [] };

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
