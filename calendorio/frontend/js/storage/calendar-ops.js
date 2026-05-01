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
