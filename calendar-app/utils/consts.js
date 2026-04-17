/**
 * Shared constants for Electron main process and preload.
 * CommonJS (required by main.js and preload.js).
 */

'use strict';

const path = require('path');
const os = require('os');

// ── Versions ─────────────────────────────────────────────────────────────────

/** Application version (Calendorio release). */
const APP_VERSION = '0.1.0';

/** Data format version — bumped when the on-disk schema changes. */
const DATA_VERSION = 1;

// ── Config ───────────────────────────────────────────────────────────────────

/**
 * Config file candidates, tried in order (nano-style):
 *   1. ~/.calendorio.config.json
 *   2. $XDG_CONFIG_HOME/calendorio/config.json  (only if XDG_CONFIG_HOME is set)
 *   3. ~/.config/calendorio/config.json
 */
function getConfigCandidates() {
  const home = os.homedir();
  const candidates = [
    path.join(home, '.calendorio.config.json'),
  ];
  if (process.env.XDG_CONFIG_HOME) {
    candidates.push(path.join(process.env.XDG_CONFIG_HOME, 'calendorio', 'config.json'));
  }
  candidates.push(path.join(home, '.config', 'calendorio', 'config.json'));
  return candidates;
}

/** The primary writable config path (used when creating a default config). */
function getDefaultConfigPath() {
  return path.join(os.homedir(), '.config', 'calendorio', 'config.json');
}

// ── Data directory ───────────────────────────────────────────────────────────

/** Environment variable that overrides the data directory. */
const DATA_DIR_ENV_VAR = 'CALENDAR_DATA_DIR';

/** Fallback data directory when not set by config or env var. */
function getDefaultDataDir() {
  return path.join(os.homedir(), '.calendorio', 'data');
}

/** Default config written on first run. */
function getDefaultInitialConfig() {
  return {
    data_dir: getDefaultDataDir(),
    default_timezone: 'auto',
  };
}

// ── Seed files ───────────────────────────────────────────────────────────────

/** Data files seeded on first run (relative to dataDir). */
const SEED_FILES = {
  'events.json': JSON.stringify({
    events: [],
    version: DATA_VERSION,
  }, null, 2),

  'groups.json': JSON.stringify({
    groups: [{
      id: 'local-default',
      name: 'Local',
      parent_id: null,
      path: 'Local',
      default_color: '#4a9eff',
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

  'deleted/events.json': JSON.stringify({
    events: [],
    version: DATA_VERSION,
  }, null, 2),

  'deleted/groups.json': JSON.stringify({
    groups: [],
    version: DATA_VERSION,
  }, null, 2),

  'extensions.json': JSON.stringify({
    version: DATA_VERSION,
    extensions: [
      'search_panel',
      'undo',
      'command_palette',
      'templates',
      'refresh_watcher',
      'event_modifiers',
      // 'location_link',
      // 'recurring_split',
      // 'reminders',
    ],
  }, null, 2),

  'keyboard_shortcuts.json': JSON.stringify({
    shortcuts: {},
    version: DATA_VERSION,
  }, null, 2),
};

/** Data files monitored for external changes (relative to dataDir). */
const DATA_FILES_TO_WATCH = ['events.json', 'groups.json', 'settings.json'];

// ── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  APP_VERSION,
  DATA_VERSION,
  getConfigCandidates,
  getDefaultConfigPath,
  DATA_DIR_ENV_VAR,
  getDefaultDataDir,
  getDefaultInitialConfig,
  SEED_FILES,
  DATA_FILES_TO_WATCH,
};
