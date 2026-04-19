/**
 * Constants and factories for the Electron main process and preload.
 * ES module.
 */

import path from 'path';
import os from 'os';
import { APP_VERSION, DATA_VERSION, LOCAL_GROUP_ID, LOCAL_GROUP_NAME, DEFINED_BY } from '../frontend/js/shared/constants.js';
import { createEvent } from '../frontend/js/shared/event-factory.js';

export { APP_VERSION, DATA_VERSION, LOCAL_GROUP_ID, LOCAL_GROUP_NAME, DEFINED_BY, createEvent };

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
    default_timezone: 'auto',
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

// ── Built-in extensions ─────────────────────────────────────────────────────
// Order matters: loaded sequentially; undo early so it captures all data events.
// The loader ensures these are always loaded, even if missing from the user's extensions.json.

export const BUILT_IN_EXTENSIONS = [
  'undo',
  'navigation',
  'quick_edit',
  'drag',
  'context_menu',
  'view_shortcuts',
  'event_ops',
  'event_navigation',
  'event_toggles',
  'ui_shortcuts',
  'search_panel',
  'command_palette',
  'event_modifiers',
  'location_link',
  'recurring_split',
  'reminders',
  'templates',
  'refresh_watcher',
];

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

    'groups.json': JSON.stringify({
      groups: [{
        id: LOCAL_GROUP_ID,
        name: LOCAL_GROUP_NAME,
        parent_id: null,
        path: LOCAL_GROUP_NAME,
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
      saved_colors: [],
      recent_colors: [],
      version: DATA_VERSION,
    }, null, 2),

    'deleted/events.json': JSON.stringify({ events: [], version: DATA_VERSION }, null, 2),
    'deleted/groups.json': JSON.stringify({ groups: [], version: DATA_VERSION }, null, 2),

    'extensions.json': JSON.stringify({
      version: DATA_VERSION,
      extensions: [...BUILT_IN_EXTENSIONS],
    }, null, 2),

    'keyboard_shortcuts.json': JSON.stringify({ shortcuts: {}, version: DATA_VERSION }, null, 2),
  };
}
