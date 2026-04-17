/**
 * Low-level JSON I/O and typed loaders/savers.
 * Private to the storage layer — not exported from storage.js.
 */

import { DATA_FILES, DATA_VERSION } from '../consts.js';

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
  return readJSON(DATA_FILES.events).events;
}

export function loadGroups() {
  return readJSON(DATA_FILES.groups).groups;
}

export function loadSettings() {
  const { version, ...settings } = readJSON(DATA_FILES.settings);
  return settings;
}

export function loadDeletedEvents() {
  return readJSON(DATA_FILES.deletedEvents).events;
}

export function loadDeletedGroups() {
  return readJSON(DATA_FILES.deletedGroups).groups;
}

// ── Typed savers ──────────────────────────────────────────────────────────────

export async function saveEvents(events) {
  await writeJSON(DATA_FILES.events, { events, version: DATA_VERSION });
}

export async function saveGroups(groups) {
  await writeJSON(DATA_FILES.groups, { groups, version: DATA_VERSION });
}

export async function saveSettings(settings) {
  await writeJSON(DATA_FILES.settings, { ...settings, version: DATA_VERSION });
}

export async function saveDeletedEvents(events) {
  await writeJSON(DATA_FILES.deletedEvents, { events, version: DATA_VERSION });
}

export async function saveDeletedGroups(groups) {
  await writeJSON(DATA_FILES.deletedGroups, { groups, version: DATA_VERSION });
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
