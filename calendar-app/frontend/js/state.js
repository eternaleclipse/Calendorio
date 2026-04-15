/**
 * Reactive state store.
 *
 * Simple pub/sub: set a key, all subscribers for that key are called.
 * Components subscribe to the keys they care about and re-render on change.
 */

import { expandRecurrence } from './util/recurrence.js';
import { DEFAULT_COLOR } from './util/color.js';

const data = {
  events: [],
  groups: [],
  settings: {},
  deletedEvents: [],
  deletedGroups: [],
  currentView: 'week',    // 'day' | 'nday' | 'week' | 'month'
  currentDate: new Date(), // the anchor date for the current view
  ndayCount: 3,            // number of days in N-day view
};

const listeners = {};

function subscribe(key, callback) {
  if (!listeners[key]) listeners[key] = [];
  listeners[key].push(callback);
  // Return unsubscribe function
  return () => {
    listeners[key] = listeners[key].filter(cb => cb !== callback);
  };
}

function get(key) {
  return data[key];
}

function set(key, value) {
  data[key] = value;
  if (listeners[key]) {
    for (const cb of listeners[key]) {
      cb(value);
    }
  }
}

/**
 * Batch-set multiple keys, then notify. Avoids redundant re-renders
 * when loading all data at once.
 */
function batchSet(updates) {
  const changedKeys = [];
  for (const [key, value] of Object.entries(updates)) {
    if (data[key] !== value) {
      data[key] = value;
      changedKeys.push(key);
    }
  }
  for (const key of changedKeys) {
    if (listeners[key]) {
      for (const cb of listeners[key]) {
        cb(data[key]);
      }
    }
  }
}

/**
 * Resolve an event's effective color (event override or group default).
 */
function resolveEventColor(event) {
  if (event.color) return event.color;
  if (event.group_id) {
    const group = data.groups.find(g => g.id === event.group_id);
    if (group) return group.default_color;
  }
  return DEFAULT_COLOR;
}

/**
 * Resolve an event's effective reminders (event override or group default).
 */
function resolveEventReminders(event) {
  if (event.reminders !== null) return event.reminders;
  if (event.group_id) {
    const group = data.groups.find(g => g.id === event.group_id);
    if (group && group.default_reminders !== null) return group.default_reminders;
  }
  return [];
}

/**
 * Check if a group (and its ancestors) are all visible.
 */
function isGroupVisible(groupId) {
  if (!groupId) return true;
  const group = data.groups.find(g => g.id === groupId);
  if (!group) return true;
  if (!group.visible) return false;
  if (group.parent_id) return isGroupVisible(group.parent_id);
  return true;
}

/**
 * Get visible events for a date range, expanding recurring events.
 */
function getVisibleEvents(startDate, endDate) {
  const result = [];
  for (const event of data.events) {
    if (!isGroupVisible(event.group_id)) continue;

    if (event.recurrence && event.recurrence.type) {
      // Expand recurring event into instances within range
      const instances = expandRecurrence(event, startDate, endDate);
      result.push(...instances);
    } else {
      const eventStart = new Date(event.start);
      const eventEnd = new Date(event.end);
      if (eventStart < endDate && eventEnd > startDate) {
        result.push(event);
      }
    }
  }
  return result;
}

export const state = {
  subscribe,
  get,
  set,
  batchSet,
  resolveEventColor,
  resolveEventReminders,
  isGroupVisible,
  getVisibleEvents,
};
