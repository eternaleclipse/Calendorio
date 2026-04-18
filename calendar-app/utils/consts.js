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

// ── Well-known IDs ───────────────────────────────────────────────────────────

/**
 * ID of the default "Local" group created on first install.
 * Must stay in sync with LOCAL_GROUP_ID in frontend/js/consts.js.
 */
const LOCAL_GROUP_ID = 'local-default';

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

// ── Event defined_by values ───────────────────────────────────────────────────

/**
 * Named constants for the event defined_by field.
 * Must stay in sync with DEFINED_BY in frontend/js/consts.js.
 */
const DEFINED_BY = Object.freeze({
  START_DURATION: ['start', 'duration'],
  START_END:      ['start', 'end'],
  END_DURATION:   ['end', 'duration'],
});

// ── Event defaults and factory ────────────────────────────────────────────────

/**
 * Default field values for a new event on the Node side.
 * Must stay in sync with DEFAULT_EVENT in frontend/js/consts.js.
 */
const NODE_DEFAULT_EVENT = Object.freeze({
  group_id:         LOCAL_GROUP_ID,
  start:            null,
  end:              null,
  duration_minutes: null,
  defined_by:       DEFINED_BY.START_DURATION,
  start_tz:         null,
  end_tz:           null,
  all_day:          false,
  color:            null,
  description:      '',
  location:         null,
  web_link:         null,
  reminders:        null,
  recurrence:       null,
  group_event_id:   null,
  is_break:         false,
  multi_day_display: 'inline',
  extra_data:       {},
});

/**
 * Create a fully-formed event object for writing to disk.
 * Mirrors the frontend's createEvent(); use when the renderer is not available.
 * @param {string} id
 * @param {Object} overrides — only the fields that differ from NODE_DEFAULT_EVENT
 * @returns {Object}
 */
function nodeCreateEvent(id, overrides = {}) {
  const now = new Date().toISOString();
  return {
    ...NODE_DEFAULT_EVENT,
    id,
    created_at: now,
    updated_at: now,
    ...overrides,
    extra_data: { ...NODE_DEFAULT_EVENT.extra_data, ...(overrides.extra_data ?? {}) },
  };
}

// ── Seed files ───────────────────────────────────────────────────────────────

/**
 * Build the welcome event seeded on first install.
 * Start time is now (rounded to the minute), duration 15 minutes.
 */
function createWelcomeEvent() {
  const now = new Date();
  now.setSeconds(0, 0);
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  return nodeCreateEvent('welcome-install', {
    title: 'Install Calendorio',
    description: 'Welcome! Calendorio is now installed.',
    start: fmt(now),
    end: fmt(new Date(now.getTime() + 15 * 60000)),
    duration_minutes: 15,
  });
}

/**
 * Returns data files to seed on first run (relative paths → JSON content).
 * Called at runtime so the welcome event gets the actual install timestamp.
 */
function getSeedFiles() {
  return {
    'events.json': JSON.stringify({
      events: [createWelcomeEvent()],
      version: DATA_VERSION,
    }, null, 2),

    'groups.json': JSON.stringify({
      groups: [{
        id: LOCAL_GROUP_ID,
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
        'location_link',
        'recurring_split',
        'reminders',
      ],
    }, null, 2),

    'keyboard_shortcuts.json': JSON.stringify({
      shortcuts: {},
      version: DATA_VERSION,
    }, null, 2),
  };
}

// ── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
  APP_VERSION,
  DATA_VERSION,
  LOCAL_GROUP_ID,
  DEFINED_BY,
  getConfigCandidates,
  getDefaultConfigPath,
  DATA_DIR_ENV_VAR,
  getDefaultDataDir,
  getDefaultInitialConfig,
  nodeCreateEvent,
  getSeedFiles,
};
