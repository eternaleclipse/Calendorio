/**
 * High-level storage API.
 *
 * Wraps window.storageBackend (provided by preload.js in Electron)
 * with business-level operations: load, save, add, update, delete, trash.
 *
 * Extension hooks (emitted on bus):
 *   event:created    { event }
 *   event:willUpdate { id, before }     — emitted before write, with old data
 *   event:updated    { event }
 *   event:willDelete { event }          — emitted before write, with full event data
 *   event:deleted    { eventId, event } — event is the now-deleted object
 *   event:restored   { event }
 */

import { bus } from './util/event-bus.js';

const backend = window.storageBackend;

const VERSION = 1;

const DATA_FILES = {
  events: 'events.json',
  groups: 'groups.json',
  settings: 'settings.json',
  deletedEvents: 'deleted/events.json',
  deletedGroups: 'deleted/groups.json',
  templates: 'templates.json',
};

const INITIAL_DATA = {
  events: () => ({ events: [], version: VERSION }),
  groups: () => ({ groups: [], version: VERSION }),
  settings: () => ({
    week_start_day: 0,
    default_view: 'week',
    day_start_hour: 7,
    time_format: '24h',
    quick_edit_step_minutes: 15,
    saved_colors: [],
    recent_colors: [],
    keyboard_shortcuts: {},
    saved_views: [],
    free_scroll: false,
    rtl_day_order: false,
    version: VERSION,
  }),
  deletedEvents: () => ({ events: [], version: VERSION }),
  deletedGroups: () => ({ groups: [], version: VERSION }),
  templates: () => ({ templates: { events: [], days: [], weeks: [] }, version: VERSION }),
};

// ── Initialization (run once on first startup) ──

/**
 * Ensure all data files exist. Creates them with initial data if missing.
 * Call this once at app startup before any other storage operations.
 * Returns true if this was a fresh init (files were created).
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

// ── Low-level file access (private) ──

function readJSON(relativePath) {
  const raw = backend.readFile(relativePath);
  if (raw === null) {
    throw new Error(`Data file missing: ${relativePath}. Was init() called?`);
  }
  return JSON.parse(raw);
}

async function writeJSON(relativePath, data) {
  await backend.writeFileAtomic(relativePath, JSON.stringify(data, null, 2));
}

// ── Typed loaders (private) ──

function loadEvents() {
  return readJSON(DATA_FILES.events).events;
}

function loadGroups() {
  return readJSON(DATA_FILES.groups).groups;
}

function loadSettings() {
  const data = readJSON(DATA_FILES.settings);
  const { version, ...settings } = data;
  return settings;
}

function loadDeletedEvents() {
  return readJSON(DATA_FILES.deletedEvents).events;
}

function loadDeletedGroups() {
  return readJSON(DATA_FILES.deletedGroups).groups;
}

// ── Typed savers (private) ──

async function saveEvents(events) {
  await writeJSON(DATA_FILES.events, { events, version: VERSION });
}

async function saveGroups(groups) {
  await writeJSON(DATA_FILES.groups, { groups, version: VERSION });
}

async function saveSettings(settings) {
  await writeJSON(DATA_FILES.settings, { ...settings, version: VERSION });
}

async function saveDeletedEvents(events) {
  await writeJSON(DATA_FILES.deletedEvents, { events, version: VERSION });
}

async function saveDeletedGroups(groups) {
  await writeJSON(DATA_FILES.deletedGroups, { groups, version: VERSION });
}

// ── Bulk load ──

async function load() {
  return {
    events: loadEvents(),
    groups: loadGroups(),
    settings: loadSettings(),
    deletedEvents: loadDeletedEvents(),
    deletedGroups: loadDeletedGroups(),
  };
}

// ── Factories ──

function generateId() {
  return crypto.randomUUID();
}

function nowISO() {
  return new Date().toISOString();
}

function createEvent(overrides = {}) {
  const now = nowISO();
  return {
    id: generateId(),
    title: '',
    group_id: null,
    start: null,
    end: null,
    duration_minutes: null,
    defined_by: ['start', 'duration'],
    start_tz: null,
    end_tz: null,
    all_day: false,
    color: null,
    description: '',
    location: null,
    web_link: null,
    reminders: null,
    recurrence: null,
    group_event_id: null,
    is_break: false,
    multi_day_display: 'inline',
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function createGroup(overrides = {}) {
  return {
    id: generateId(),
    name: 'New Group',
    parent_id: null,
    path: '',
    default_color: '#4a9eff',
    default_reminders: null,
    sort_order: 0,
    visible: true,
    ...overrides,
  };
}

// ── Event operations ──

async function addEvent(overrides) {
  const events = loadEvents();
  const newEvent = createEvent(overrides);
  events.push(newEvent);
  await saveEvents(events);
  bus.emit('event:created', { event: newEvent });
  return newEvent;
}

async function updateEvent(id, changes) {
  const events = loadEvents();
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) throw new Error(`Event not found: ${id}`);
  const before = { ...events[idx] };
  bus.emit('event:willUpdate', { id, before });
  events[idx] = { ...events[idx], ...changes, updated_at: nowISO() };
  await saveEvents(events);
  bus.emit('event:updated', { event: events[idx], before });
  return events[idx];
}

async function deleteEvent(id) {
  const events = loadEvents();
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) throw new Error(`Event not found: ${id}`);

  const [removed] = events.splice(idx, 1);
  bus.emit('event:willDelete', { event: { ...removed } });
  removed.deleted_at = nowISO();

  const deletedEvents = loadDeletedEvents();
  deletedEvents.push(removed);

  await saveEvents(events);
  await saveDeletedEvents(deletedEvents);
  bus.emit('event:deleted', { eventId: id, event: removed });
}

async function restoreEvent(id) {
  const deletedEvents = loadDeletedEvents();
  const idx = deletedEvents.findIndex(e => e.id === id);
  if (idx === -1) throw new Error(`Deleted event not found: ${id}`);

  const [restored] = deletedEvents.splice(idx, 1);
  delete restored.deleted_at;
  restored.updated_at = nowISO();

  const events = loadEvents();
  events.push(restored);

  await saveEvents(events);
  await saveDeletedEvents(deletedEvents);
  bus.emit('event:restored', { event: restored });
}

async function permanentlyDeleteEvent(id) {
  const deletedEvents = loadDeletedEvents();
  const idx = deletedEvents.findIndex(e => e.id === id);
  if (idx === -1) throw new Error(`Deleted event not found: ${id}`);
  deletedEvents.splice(idx, 1);
  await saveDeletedEvents(deletedEvents);
}

// ── Group operations ──

async function addGroup(overrides) {
  const groups = loadGroups();
  const newGroup = createGroup({
    sort_order: groups.length,
    ...overrides,
  });
  newGroup.path = computeGroupPath(newGroup, groups);
  groups.push(newGroup);
  await saveGroups(groups);
  return newGroup;
}

async function updateGroup(id, changes) {
  const groups = loadGroups();
  const idx = groups.findIndex(g => g.id === id);
  if (idx === -1) throw new Error(`Group not found: ${id}`);
  groups[idx] = { ...groups[idx], ...changes };
  recomputePaths(groups);
  await saveGroups(groups);
  return groups[idx];
}

async function deleteGroup(id) {
  const groups = loadGroups();
  const idx = groups.findIndex(g => g.id === id);
  if (idx === -1) throw new Error(`Group not found: ${id}`);

  const toDelete = collectDescendants(id, groups);
  const removed = groups.filter(g => toDelete.has(g.id));
  const remaining = groups.filter(g => !toDelete.has(g.id));

  const now = nowISO();
  const deletedGroups = loadDeletedGroups();
  for (const g of removed) {
    g.deleted_at = now;
    deletedGroups.push(g);
  }

  // Orphan events in deleted groups
  const events = loadEvents();
  let eventsChanged = false;
  for (const event of events) {
    if (toDelete.has(event.group_id)) {
      event.group_id = null;
      event.updated_at = now;
      eventsChanged = true;
    }
  }

  await saveGroups(remaining);
  await saveDeletedGroups(deletedGroups);
  if (eventsChanged) {
    await saveEvents(events);
  }
}

async function restoreGroup(id) {
  const deletedGroups = loadDeletedGroups();
  const idx = deletedGroups.findIndex(g => g.id === id);
  if (idx === -1) throw new Error(`Deleted group not found: ${id}`);

  const [restored] = deletedGroups.splice(idx, 1);
  delete restored.deleted_at;

  const groups = loadGroups();
  if (restored.parent_id && !groups.find(g => g.id === restored.parent_id)) {
    restored.parent_id = null;
  }
  groups.push(restored);
  recomputePaths(groups);

  await saveGroups(groups);
  await saveDeletedGroups(deletedGroups);
}

async function toggleGroupVisibility(id, visible) {
  const groups = loadGroups();
  const descendants = collectDescendants(id, groups);
  for (const g of groups) {
    if (descendants.has(g.id)) {
      g.visible = visible;
    }
  }
  await saveGroups(groups);
}

// ── Group helpers ──

function computeGroupPath(group, allGroups) {
  const parts = [group.name];
  let current = group;
  while (current.parent_id) {
    const parent = allGroups.find(g => g.id === current.parent_id);
    if (!parent) break;
    parts.unshift(parent.name);
    current = parent;
  }
  return parts.join('/');
}

function recomputePaths(groups) {
  for (const g of groups) {
    g.path = computeGroupPath(g, groups);
  }
}

function collectDescendants(id, groups) {
  const set = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const g of groups) {
      if (g.parent_id && set.has(g.parent_id) && !set.has(g.id)) {
        set.add(g.id);
        changed = true;
      }
    }
  }
  return set;
}

// ── Generic file I/O for extensions ──

/**
 * Read an arbitrary JSON file from the data directory.
 * Returns the parsed object, or null if the file does not exist.
 * @param {string} relativePath
 */
function readDataFile(relativePath) {
  const raw = backend.readFile(relativePath);
  return raw ? JSON.parse(raw) : null;
}

/**
 * Write an arbitrary JSON object to the data directory atomically.
 * @param {string} relativePath
 * @param {Object} data
 */
async function writeDataFile(relativePath, data) {
  await backend.writeFileAtomic(relativePath, JSON.stringify(data, null, 2));
}

// ── Sync detection ──

function onExternalChange(callback) {
  if (backend.onFileChanged) {
    backend.onFileChanged(callback);
  }
}

function removeExternalChangeListener(callback) {
  if (backend.removeFileChangedListener) {
    backend.removeFileChangedListener(callback);
  }
}

// ── Public API ──

export const storage = {
  init,
  load,
  saveSettings,
  saveDeletedEvents,
  saveDeletedGroups,
  addEvent,
  updateEvent,
  deleteEvent,
  restoreEvent,
  permanentlyDeleteEvent,
  addGroup,
  updateGroup,
  deleteGroup,
  restoreGroup,
  toggleGroupVisibility,
  onExternalChange,
  removeExternalChangeListener,
  createEvent,
  createGroup,
  readDataFile,
  writeDataFile,
};
