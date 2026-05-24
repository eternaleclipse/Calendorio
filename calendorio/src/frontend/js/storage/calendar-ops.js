/**
 * Calendar CRUD operations.
 *
 * Bus events emitted (see BUS_EVENT_LEVELS in logger.js for log verbosity):
 *   calendar:created    { calendar }
 *   calendar:willUpdate { id, before }
 *   calendar:updated    { calendar, before }
 *   calendar:willDelete { calendar }
 *   calendar:deleted    { calendarId, calendar }
 *   calendar:restored   { calendar }
 *   calendar:visibilityChanged { id, visible, descendants, before }
 */

import { bus } from '../util/event-bus.js';
import { DEFAULT_CALENDAR } from '../consts.js';
import {
  generateId, nowISO,
  loadCalendars, saveCalendars,
  loadDeletedCalendars, saveDeletedCalendars,
  loadEvents, saveEvents,
} from './loaders.js';

// ── Factory ───────────────────────────────────────────────────────────────────

export function createCalendar(overrides = {}) {
  return {
    ...DEFAULT_CALENDAR,
    id: generateId(),
    ...overrides,
  };
}

// ── Operations ────────────────────────────────────────────────────────────────

export async function addCalendar(overrides) {
  const calendars = loadCalendars();
  const newCalendar = createCalendar({
    sort_order: calendars.length,
    ...overrides,
  });
  newCalendar.path = computeCalendarPath(newCalendar, calendars);
  calendars.push(newCalendar);
  await saveCalendars(calendars);
  bus.emit('calendar:created', { calendar: newCalendar });
  return newCalendar;
}

export async function updateCalendar(id, changes) {
  const calendars = loadCalendars();
  const idx = calendars.findIndex(c => c.id === id);
  if (idx === -1) throw new Error(`Calendar not found: ${id}`);
  const before = { ...calendars[idx] };
  bus.emit('calendar:willUpdate', { id, before });
  calendars[idx] = { ...calendars[idx], ...changes };
  recomputePaths(calendars);
  await saveCalendars(calendars);
  bus.emit('calendar:updated', { calendar: calendars[idx], before });
  return calendars[idx];
}

export async function deleteCalendar(id) {
  const calendars = loadCalendars();
  const idx = calendars.findIndex(c => c.id === id);
  if (idx === -1) throw new Error(`Calendar not found: ${id}`);

  const toDelete = collectDescendants(id, calendars);
  const removed = calendars.filter(c => toDelete.has(c.id));
  const remaining = calendars.filter(c => !toDelete.has(c.id));

  const now = nowISO();
  const deletedCalendars = loadDeletedCalendars();
  for (const cal of removed) {
    bus.emit('calendar:willDelete', { calendar: { ...cal } });
    cal.deleted_at = now;
    deletedCalendars.push(cal);
  }

  // Orphan events whose calendar is being deleted
  const events = loadEvents();
  let eventsChanged = false;
  for (const event of events) {
    if (toDelete.has(event.calendar_id)) {
      event.calendar_id = null;
      event.updated_at = now;
      eventsChanged = true;
    }
  }

  await saveCalendars(remaining);
  await saveDeletedCalendars(deletedCalendars);
  if (eventsChanged) await saveEvents(events);

  for (const cal of removed) {
    bus.emit('calendar:deleted', { calendarId: cal.id, calendar: cal });
  }
}

export async function restoreCalendar(id) {
  const deletedCalendars = loadDeletedCalendars();
  const idx = deletedCalendars.findIndex(c => c.id === id);
  if (idx === -1) throw new Error(`Deleted calendar not found: ${id}`);
  const [restored] = deletedCalendars.splice(idx, 1);
  delete restored.deleted_at;
  const calendars = loadCalendars();
  // Detach from parent if parent no longer exists
  if (restored.parent_id && !calendars.find(c => c.id === restored.parent_id)) {
    restored.parent_id = null;
  }
  calendars.push(restored);
  recomputePaths(calendars);
  await saveCalendars(calendars);
  await saveDeletedCalendars(deletedCalendars);
  bus.emit('calendar:restored', { calendar: restored });
}

export async function toggleCalendarVisibility(id, visible) {
  const calendars = loadCalendars();
  const descendants = collectDescendants(id, calendars);
  const before = {};
  for (const cal of calendars) {
    if (descendants.has(cal.id)) {
      before[cal.id] = cal.visible;
      cal.visible = visible;
    }
  }
  await saveCalendars(calendars);
  bus.emit('calendar:visibilityChanged', { id, visible, descendants: [...descendants], before });
}

/**
 * Apply a visibility snapshot: set specific calendars visible or hidden.
 * Calendars not in either list are left unchanged (handles calendars added
 * after the snapshot was taken).
 *
 * @param {string[]} visibleIds - calendar IDs to make visible
 * @param {string[]} hiddenIds  - calendar IDs to hide
 */
export async function applyCalendarVisibilitySnapshot(visibleIds, hiddenIds) {
  const calendars = loadCalendars();
  const showSet = new Set(visibleIds);
  const hideSet = new Set(hiddenIds);
  for (const cal of calendars) {
    if (showSet.has(cal.id)) cal.visible = true;
    else if (hideSet.has(cal.id)) cal.visible = false;
  }
  await saveCalendars(calendars);
}

// ── Reorder ──────────────────────────────────────────────────────────────────

function normalizeSortOrder(calendars) {
  const groups = new Map();
  for (const c of calendars) {
    const key = c.parent_id ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  for (const siblings of groups.values()) {
    siblings.sort((a, b) => a.sort_order - b.sort_order);
    siblings.forEach((c, i) => { c.sort_order = i; });
  }
}

function sortOrderSnapshot(calendars) {
  return calendars.map(c => ({ id: c.id, sort_order: c.sort_order }));
}

export async function moveCalendar(id, direction) {
  const calendars = loadCalendars();
  const cal = calendars.find(c => c.id === id);
  if (!cal) return;
  const siblings = calendars
    .filter(c => (c.parent_id ?? null) === (cal.parent_id ?? null))
    .sort((a, b) => a.sort_order - b.sort_order);
  const idx = siblings.indexOf(cal);
  const target = idx + direction;
  if (target < 0 || target >= siblings.length) return;
  const before = sortOrderSnapshot(calendars);
  const tmp = cal.sort_order;
  cal.sort_order = siblings[target].sort_order;
  siblings[target].sort_order = tmp;
  normalizeSortOrder(calendars);
  await saveCalendars(calendars);
  bus.emit('calendar:reordered', { description: `Move calendar "${cal.name}"`, before, after: sortOrderSnapshot(calendars) });
}

export async function sortCalendarsAlpha(caseSensitive) {
  const calendars = loadCalendars();
  const before = sortOrderSnapshot(calendars);
  const groups = new Map();
  for (const c of calendars) {
    const key = c.parent_id ?? '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  const sensitivity = caseSensitive ? 'variant' : 'base';
  for (const siblings of groups.values()) {
    siblings.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity }));
    siblings.forEach((c, i) => { c.sort_order = i; });
  }
  await saveCalendars(calendars);
  bus.emit('calendar:reordered', { description: 'Sort calendars alphabetically', before, after: sortOrderSnapshot(calendars) });
}

export async function reorderCalendarDrop(draggedId, targetId, position) {
  const calendars = loadCalendars();
  const dragged = calendars.find(c => c.id === draggedId);
  const target = calendars.find(c => c.id === targetId);
  if (!dragged || !target) return;
  if ((dragged.parent_id ?? null) !== (target.parent_id ?? null)) return;
  const before = sortOrderSnapshot(calendars);
  const siblings = calendars
    .filter(c => (c.parent_id ?? null) === (dragged.parent_id ?? null))
    .sort((a, b) => a.sort_order - b.sort_order);
  const filtered = siblings.filter(c => c.id !== draggedId);
  const targetIdx = filtered.indexOf(target);
  const insertIdx = position === 'before' ? targetIdx : targetIdx + 1;
  filtered.splice(insertIdx, 0, dragged);
  filtered.forEach((c, i) => { c.sort_order = i; });
  await saveCalendars(calendars);
  bus.emit('calendar:reordered', { description: `Move calendar "${dragged.name}"`, before, after: sortOrderSnapshot(calendars) });
}

export async function applyCalendarSortOrder(snapshot) {
  const calendars = loadCalendars();
  const map = new Map(snapshot.map(s => [s.id, s.sort_order]));
  for (const cal of calendars) {
    if (map.has(cal.id)) cal.sort_order = map.get(cal.id);
  }
  await saveCalendars(calendars);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function computeCalendarPath(calendar, allCalendars) {
  const parts = [calendar.name];
  let current = calendar;
  while (current.parent_id) {
    const parent = allCalendars.find(c => c.id === current.parent_id);
    if (!parent) break;
    parts.unshift(parent.name);
    current = parent;
  }
  return parts.join('/');
}

function recomputePaths(calendars) {
  for (const cal of calendars) {
    cal.path = computeCalendarPath(cal, calendars);
  }
}

function collectDescendants(id, calendars) {
  const set = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const cal of calendars) {
      if (cal.parent_id && set.has(cal.parent_id) && !set.has(cal.id)) {
        set.add(cal.id);
        changed = true;
      }
    }
  }
  return set;
}
