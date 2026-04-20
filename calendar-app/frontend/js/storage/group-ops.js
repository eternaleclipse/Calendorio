/**
 * Group CRUD operations.
 *
 * Bus events emitted (see BUS_EVENT_LEVELS in logger.js for log verbosity):
 *   group:created    { group }
 *   group:willUpdate { id, before }
 *   group:updated    { group, before }
 *   group:willDelete { group }
 *   group:deleted    { groupId, group }
 *   group:restored   { group }
 */

import { bus } from '../util/event-bus.js';
import { DEFAULT_GROUP } from '../consts.js';
import {
  generateId, nowISO,
  loadGroups, saveGroups,
  loadDeletedGroups, saveDeletedGroups,
  loadEvents, saveEvents,
} from './loaders.js';

// ── Factory ───────────────────────────────────────────────────────────────────

export function createGroup(overrides = {}) {
  return {
    ...DEFAULT_GROUP,
    id: generateId(),
    ...overrides,
  };
}

// ── Operations ────────────────────────────────────────────────────────────────

export async function addGroup(overrides) {
  const groups = loadGroups();
  const newGroup = createGroup({
    sort_order: groups.length,
    ...overrides,
  });
  newGroup.path = computeGroupPath(newGroup, groups);
  groups.push(newGroup);
  await saveGroups(groups);
  bus.emit('group:created', { group: newGroup });
  return newGroup;
}

export async function updateGroup(id, changes) {
  const groups = loadGroups();
  const idx = groups.findIndex(g => g.id === id);
  if (idx === -1) throw new Error(`Group not found: ${id}`);
  const before = { ...groups[idx] };
  bus.emit('group:willUpdate', { id, before });
  groups[idx] = { ...groups[idx], ...changes };
  recomputePaths(groups);
  await saveGroups(groups);
  bus.emit('group:updated', { group: groups[idx], before });
  return groups[idx];
}

export async function deleteGroup(id) {
  const groups = loadGroups();
  const idx = groups.findIndex(g => g.id === id);
  if (idx === -1) throw new Error(`Group not found: ${id}`);

  const toDelete = collectDescendants(id, groups);
  const removed = groups.filter(g => toDelete.has(g.id));
  const remaining = groups.filter(g => !toDelete.has(g.id));

  const now = nowISO();
  const deletedGroups = loadDeletedGroups();
  for (const g of removed) {
    bus.emit('group:willDelete', { group: { ...g } });
    g.deleted_at = now;
    deletedGroups.push(g);
  }

  // Orphan events whose group is being deleted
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
  if (eventsChanged) await saveEvents(events);

  for (const g of removed) {
    bus.emit('group:deleted', { groupId: g.id, group: g });
  }
}

export async function restoreGroup(id) {
  const deletedGroups = loadDeletedGroups();
  const idx = deletedGroups.findIndex(g => g.id === id);
  if (idx === -1) throw new Error(`Deleted group not found: ${id}`);
  const [restored] = deletedGroups.splice(idx, 1);
  delete restored.deleted_at;
  const groups = loadGroups();
  // Detach from parent if parent no longer exists
  if (restored.parent_id && !groups.find(g => g.id === restored.parent_id)) {
    restored.parent_id = null;
  }
  groups.push(restored);
  recomputePaths(groups);
  await saveGroups(groups);
  await saveDeletedGroups(deletedGroups);
  bus.emit('group:restored', { group: restored });
}

export async function toggleGroupVisibility(id, visible) {
  const groups = loadGroups();
  const descendants = collectDescendants(id, groups);
  for (const g of groups) {
    if (descendants.has(g.id)) g.visible = visible;
  }
  await saveGroups(groups);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function computeGroupPath(group, allGroups) {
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
