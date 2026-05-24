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
 *   calendar:created    { calendar }
 *   calendar:willUpdate { id, before }
 *   calendar:updated    { calendar, before }
 *   calendar:willDelete { calendar }
 *   calendar:deleted    { calendarId, calendar }
 *   calendar:restored   { calendar }
 */

import { bus } from './util/event-bus.js';
import { DATA_FILES, INITIAL_DATA, DATA_VERSION } from './consts.js';
import {
  loadEvents, loadCalendars, loadSettings,
  loadDeletedEvents, loadDeletedCalendars,
  saveSettings, writeJSON,
  loadKeyboardShortcuts, saveKeyboardShortcuts,
} from './storage/loaders.js';
import {
  createEvent, addEvent, updateEvent,
  deleteEvent, restoreEvent, permanentlyDeleteEvent,
} from './storage/event-ops.js';
import {
  createCalendar, addCalendar, updateCalendar,
  deleteCalendar, restoreCalendar, toggleCalendarVisibility,
  applyCalendarVisibilitySnapshot, moveCalendar, sortCalendarsAlpha,
  reorderCalendarDrop, applyCalendarSortOrder,
} from './storage/calendar-ops.js';

// Re-exports (grouped by source module)
export { saveSettings, loadKeyboardShortcuts, saveKeyboardShortcuts };
export { createEvent, addEvent, updateEvent, deleteEvent, restoreEvent, permanentlyDeleteEvent };
export { createCalendar, addCalendar, updateCalendar, deleteCalendar, restoreCalendar, toggleCalendarVisibility, applyCalendarVisibilitySnapshot, moveCalendar, sortCalendarsAlpha, reorderCalendarDrop, applyCalendarSortOrder };

const backend = window.storageBackend;

// ── Initialization ────────────────────────────────────────────────────────────

/**
 * Ensure all data files exist. Creates them with initial data if missing.
 * Call once at app startup before any other storage operations.
 */
export async function init() {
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

export async function load() {
  return {
    events:           loadEvents(),
    calendars:        loadCalendars(),
    settings:         loadSettings(),
    deletedEvents:    loadDeletedEvents(),
    deletedCalendars: loadDeletedCalendars(),
  };
}

// ── Generic file I/O for extensions ──────────────────────────────────────────

/**
 * Read an arbitrary JSON file from the data directory.
 * Returns the parsed object, or null if the file does not exist.
 */
export function readDataFile(relativePath) {
  const raw = backend.readFile(relativePath);
  return raw ? JSON.parse(raw) : null;
}

/**
 * Write an arbitrary JSON object to the data directory atomically.
 */
export async function writeDataFile(relativePath, data) {
  await backend.writeFileAtomic(relativePath, JSON.stringify(data, null, 2));
}

// ── External-change detection ─────────────────────────────────────────────────

/**
 * Register a callback for externally-detected file changes.
 * The callback receives the changed file's basename (e.g. 'events.json').
 */
export function onExternalChange(callback) {
  backend.onFileChanged?.(callback);
}

export function removeExternalChangeListener(callback) {
  backend.removeFileChangedListener?.(callback);
}

/**
 * Start the file watcher. Called explicitly by the refresh_watcher extension.
 */
export function startWatching() {
  backend.startWatching?.();
}

// ── Deleted data helpers ──────────────────────────────────────────────────────

export async function saveDeletedEvents(events) {
  return writeJSON(DATA_FILES.deletedEvents, { events, version: DATA_VERSION });
}

export async function saveDeletedCalendars(calendars) {
  return writeJSON(DATA_FILES.deletedCalendars, { calendars, version: DATA_VERSION });
}
