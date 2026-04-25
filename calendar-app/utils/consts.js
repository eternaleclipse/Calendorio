/**
 * Constants and factories for the Electron main process and preload.
 * ES module.
 */

import path from 'path';
import os from 'os';
import { APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, LOCAL_CALENDAR_NAME, DEFINED_BY } from '../frontend/js/shared/consts.js';
import { createEvent } from '../frontend/js/shared/event-factory.js';

export { APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, LOCAL_CALENDAR_NAME, DEFINED_BY, createEvent };

// ── Config ───────────────────────────────────────────────────────────────────

/**
 * Config file candidates, tried in order (nano-style):
 *   1. ~/.calendorio.config.json
 *   2. $XDG_CONFIG_HOME/calendorio/config.json  (only if XDG_CONFIG_HOME is set)
 *   3. ~/.config/calendorio/config.json
 */
export function getConfigCandidates() {
  const home = os.homedir();
  const candidates = [path.join(home, '.calendorio.config.json')];
  if (process.env.XDG_CONFIG_HOME) {
    candidates.push(path.join(process.env.XDG_CONFIG_HOME, 'calendorio', 'config.json'));
  }
  candidates.push(path.join(home, '.config', 'calendorio', 'config.json'));
  return candidates;
}

/** The primary writable config path (used when creating a default config). */
export function getDefaultConfigPath() {
  return path.join(os.homedir(), '.config', 'calendorio', 'config.json');
}

// ── Data directory ───────────────────────────────────────────────────────────

/** Environment variable that overrides the data directory. */
export const DATA_DIR_ENV_VAR = 'CALENDAR_DATA_DIR';

/** Fallback data directory when not set by config or env var. */
export function getDefaultDataDir() {
  return path.join(os.homedir(), '.calendorio', 'data');
}

/** Default config written on first run. */
export function getDefaultInitialConfig() {
  return {
    data_dir: getDefaultDataDir(),
  };
}

// ── Seed files ───────────────────────────────────────────────────────────────

/**
 * Build the welcome event seeded on first install.
 * Defined by start + duration (15 min). Start is now() rounded down to the
 * nearest 15-minute boundary so the event aligns with the grid.
 * Passes a stable id so re-seeding (e.g. after a data-dir wipe) is idempotent.
 */
function createWelcomeEvent() {
  const now = new Date();
  now.setMinutes(Math.floor(now.getMinutes() / 15) * 15, 0, 0);
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  return createEvent({
    id: 'welcome-install',
    title: 'Install Calendorio',
    description: 'Welcome! Calendorio is now installed.',
    start: fmt(now),
    duration_minutes: 15,
    defined_by: DEFINED_BY.START_DURATION,
  });
}

// ── Built-in extension load order ────────────────────────────────────────────
// Extensions are auto-discovered from frontend/js/extensions/ by the loader.
// Only extensions that genuinely need to load early are listed here.
// Everything else loads at default priority, sorted alphabetically.

export const EXTENSION_LOAD_ORDER = {
  undo: 10,         // must register bus listeners before other extensions emit data events
  context_menu: 20, // must load before extensions that listen to contextMenu:opening
  meta_base: 200,   // loads after all individual extensions
};

export const EXTENSION_DEFAULT_PRIORITY = 100;

/**
 * Returns data files to seed on first run (relative paths → JSON content).
 * Called at runtime so the welcome event gets the actual install timestamp.
 */
export function getSeedFiles() {
  return {
    'events.json': JSON.stringify({
      events: [createWelcomeEvent()],
      version: DATA_VERSION,
    }, null, 2),

    'calendars.json': JSON.stringify({
      calendars: [{
        id: LOCAL_CALENDAR_ID,
        name: LOCAL_CALENDAR_NAME,
        parent_id: null,
        path: LOCAL_CALENDAR_NAME,
        default_color: '#4a9eff',
        default_duration_minutes: 60,
        default_reminders: null,
        sort_order: 0,
        visible: true,
      }],
      version: DATA_VERSION,
    }, null, 2),

    'settings.json': JSON.stringify({
      week_start_day: 0,
      default_view: 'week',
      day_start_hour: 7,
      time_format: '24h',
      after_delete_select: 'previous',
      saved_colors: [],
      recent_colors: [],
      version: DATA_VERSION,
    }, null, 2),

    'deleted/events.json': JSON.stringify({ events: [], version: DATA_VERSION }, null, 2),
    'deleted/calendars.json': JSON.stringify({ calendars: [], version: DATA_VERSION }, null, 2),

    'extensions.json': JSON.stringify({
      version: DATA_VERSION,
      extensions: ['meta_base'],
    }, null, 2),

    'keyboard_shortcuts.json': JSON.stringify({ shortcuts: {}, version: DATA_VERSION }, null, 2),
  };
}
