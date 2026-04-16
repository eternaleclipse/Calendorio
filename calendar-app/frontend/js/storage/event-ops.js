/**
 * Event CRUD operations.
 *
 * Bus events emitted:
 *   event:created    { event }
 *   event:willUpdate { id, before }
 *   event:updated    { event, before }
 *   event:willDelete { event }
 *   event:deleted    { eventId, event }
 *   event:restored   { event }
 */

import { bus } from '../util/event-bus.js';
import { DEFAULT_EVENT } from '../consts.js';
import {
  generateId, nowISO,
  loadEvents, saveEvents,
  loadDeletedEvents, saveDeletedEvents,
} from './loaders.js';

// ── Factory ───────────────────────────────────────────────────────────────────

export function createEvent(overrides = {}) {
  const now = nowISO();
  return {
    ...DEFAULT_EVENT,
    id: generateId(),
    created_at: now,
    updated_at: now,
    ...overrides,
    // Ensure extra_data is always an object even if overrides tries to set it to null
    extra_data: { ...DEFAULT_EVENT.extra_data, ...(overrides.extra_data ?? {}) },
  };
}

// ── Operations ────────────────────────────────────────────────────────────────

export async function addEvent(overrides) {
  const events = loadEvents();
  const newEvent = createEvent(overrides);
  events.push(newEvent);
  await saveEvents(events);
  bus.emit('event:created', { event: newEvent });
  return newEvent;
}

export async function updateEvent(id, changes) {
  const events = loadEvents();
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) throw new Error(`Event not found: ${id}`);
  const before = { ...events[idx] };
  bus.emit('event:willUpdate', { id, before });
  events[idx] = {
    ...events[idx],
    ...changes,
    updated_at: nowISO(),
    // Deep-merge extra_data so extensions don't clobber each other's keys
    extra_data: { ...(events[idx].extra_data ?? {}), ...(changes.extra_data ?? {}) },
  };
  await saveEvents(events);
  bus.emit('event:updated', { event: events[idx], before });
  return events[idx];
}

export async function deleteEvent(id) {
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

export async function restoreEvent(id) {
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

export async function permanentlyDeleteEvent(id) {
  const deletedEvents = loadDeletedEvents();
  const idx = deletedEvents.findIndex(e => e.id === id);
  if (idx === -1) throw new Error(`Deleted event not found: ${id}`);
  deletedEvents.splice(idx, 1);
  await saveDeletedEvents(deletedEvents);
}
