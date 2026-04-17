/**
 * High-level storage API.
 *
 * Wraps window.storageBackend (provided by preload.js in Electron)
 * with business-level operations: load, save, add, update, delete, trash.
 *
 * Extension hooks (bus events):
 *   event:created    { event }
 *   event:willUpdate { id, before }
 *   event:updated    { event, before }
 *   event:willDelete { event }
 *   event:deleted    { eventId, event }
 *   event:restored   { event }
 *
 *   group:created    { group }
 *   group:willUpdate { id, before }
 *   group:updated    { group, before }
 *   group:willDelete { group }
 *   group:deleted    { groupId, group }
 *   group:restored   { group }
 */

import { bus } from './util/event-bus.js';
import { DATA_FILES, INITIAL_DATA, DATA_VERSION } from './consts.js';
import {
  loadEvents, loadGroups, loadSettings,
  loadDeletedEvents, loadDeletedGroups,
  saveSettings, writeJSON,
  loadKeyboardShortcuts, saveKeyboardShortcuts,
} from './storage/loaders.js';
import {
  createEvent, addEvent, updateEvent,
  deleteEvent, restoreEvent, permanentlyDeleteEvent,
} from './storage/event-ops.js';
import {
  createGroup, addGroup, updateGroup,
  deleteGroup, restoreGroup, toggleGroupVisibility,
} from './storage/group-ops.js';

const backend = window.storageBackend;

// ── Initialization ────────────────────────────────────────────────────────────

/**
 * Ensure all data files exist. Creates them with initial data if missing.
 * Call once at app startup before any other storage operations.
 */
async function init() {
  let freshInit = false;
  for (const [key, relativePath] of Object.entries(DATA_FILES)) {
    const raw = backend.readFile(relativePath);
    if (raw === null) {
      await backend.writeFileAtomic(relativePath, JSON.stringify(INITIAL_DATA[key](), null, 2));
      freshInit = true;
    }
  }
  return freshInit;
}

// ── Bulk load ─────────────────────────────────────────────────────────────────

async function load() {
  return {
    events:        loadEvents(),
    groups:        loadGroups(),
    settings:      loadSettings(),
    deletedEvents: loadDeletedEvents(),
    deletedGroups: loadDeletedGroups(),
  };
}

// ── Generic file I/O for extensions ──────────────────────────────────────────

/**
 * Read an arbitrary JSON file from the data directory.
 * Returns the parsed object, or null if the file does not exist.
 */
function readDataFile(relativePath) {
  const raw = backend.readFile(relativePath);
  return raw ? JSON.parse(raw) : null;
}

/**
 * Write an arbitrary JSON object to the data directory atomically.
 */
async function writeDataFile(relativePath, data) {
  await backend.writeFileAtomic(relativePath, JSON.stringify(data, null, 2));
}

// ── External-change detection ─────────────────────────────────────────────────

/**
 * Register a callback for externally-detected file changes.
 * The callback receives the changed file's basename (e.g. 'events.json').
 */
function onExternalChange(callback) {
  backend.onFileChanged?.(callback);
}

function removeExternalChangeListener(callback) {
  backend.removeFileChangedListener?.(callback);
}

/**
 * Start the file watcher. Called explicitly by the refresh_watcher extension.
 */
function startWatching() {
  backend.startWatching?.();
}

// ── Public API ────────────────────────────────────────────────────────────────

export const storage = {
  // Lifecycle
  init,
  load,
  // Settings
  saveSettings,
  // Keyboard shortcuts
  loadKeyboardShortcuts,
  saveKeyboardShortcuts,
  // Events
  createEvent,
  addEvent,
  updateEvent,
  deleteEvent,
  restoreEvent,
  permanentlyDeleteEvent,
  // Groups
  createGroup,
  addGroup,
  updateGroup,
  deleteGroup,
  restoreGroup,
  toggleGroupVisibility,
  // Deleted
  saveDeletedEvents: async (events) => writeJSON(DATA_FILES.deletedEvents, { events, version: DATA_VERSION }),
  saveDeletedGroups: async (groups) => writeJSON(DATA_FILES.deletedGroups, { groups, version: DATA_VERSION }),
  // Generic file I/O for extensions
  readDataFile,
  writeDataFile,
  // External change detection
  onExternalChange,
  removeExternalChangeListener,
  startWatching,
};
