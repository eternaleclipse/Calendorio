/**
 * Low-level JSON I/O and typed loaders/savers.
 * Private to the storage layer — not exported from storage.js.
 */

import { DATA_FILES, DATA_VERSION, INITIAL_DATA, DEFAULT_EVENT, DEFAULT_CALENDAR } from '../consts.js';

const backend = window.storageBackend;

// ── Utilities ────────────────────────────────────────────────────────────────

export function generateId() {
  return crypto.randomUUID();
}

export function nowISO() {
  return new Date().toISOString();
}

// ── Raw JSON I/O ─────────────────────────────────────────────────────────────

export function readJSON(relativePath) {
  const raw = backend.readFile(relativePath);
  if (raw === null) {
    throw new Error(`Data file missing: ${relativePath}. Was storage.init() called?`);
  }
  return JSON.parse(raw);
}

export async function writeJSON(relativePath, data) {
  await backend.writeFileAtomic(relativePath, JSON.stringify(data, null, 2));
}

// ── Typed loaders ─────────────────────────────────────────────────────────────

export function loadEvents() {
  return readJSON(DATA_FILES.events).events.map(e => ({ ...DEFAULT_EVENT, ...e }));
}

export function loadCalendars() {
  return readJSON(DATA_FILES.calendars).calendars.map(c => ({ ...DEFAULT_CALENDAR, ...c }));
}

export function loadSettings() {
  const { version, ...stored } = readJSON(DATA_FILES.settings);
  const { version: _, ...defaults } = INITIAL_DATA.settings();
  return { ...defaults, ...stored };
}

export function loadDeletedEvents() {
  return readJSON(DATA_FILES.deletedEvents).events.map(e => ({ ...DEFAULT_EVENT, ...e }));
}

export function loadDeletedCalendars() {
  return readJSON(DATA_FILES.deletedCalendars).calendars.map(c => ({ ...DEFAULT_CALENDAR, ...c }));
}

// ── Typed savers ──────────────────────────────────────────────────────────────

export async function saveEvents(events) {
  await writeJSON(DATA_FILES.events, { events, version: DATA_VERSION });
}

export async function saveCalendars(calendars) {
  await writeJSON(DATA_FILES.calendars, { calendars, version: DATA_VERSION });
}

export async function saveSettings(settings) {
  await writeJSON(DATA_FILES.settings, { ...settings, version: DATA_VERSION });
}

export async function saveDeletedEvents(events) {
  await writeJSON(DATA_FILES.deletedEvents, { events, version: DATA_VERSION });
}

export async function saveDeletedCalendars(calendars) {
  await writeJSON(DATA_FILES.deletedCalendars, { calendars, version: DATA_VERSION });
}

export function loadKeyboardShortcuts() {
  const raw = backend.readFile(DATA_FILES.keyboardShortcuts);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed.shortcuts || {};
  } catch { return {}; }
}

export async function saveKeyboardShortcuts(shortcuts) {
  await writeJSON(DATA_FILES.keyboardShortcuts, { shortcuts, version: DATA_VERSION });
}
