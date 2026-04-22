/**
 * Reactive state store.
 *
 * Simple pub/sub: set a key, all subscribers for that key are called.
 * Components subscribe to the keys they care about and re-render on change.
 */

import { expandRecurrence } from './util/recurrence.js';
import { DEFAULT_COLOR } from './util/color.js';
import { resolveTime } from './util/time-calc.js';

const data = {
  events: [],
  calendars: [],
  settings: {},
  deletedEvents: [],
  deletedCalendars: [],
  currentView: 'week',    // 'day' | 'nday' | 'week' | 'month'
  currentDate: new Date(), // the anchor date for the current view
  ndayCount: 5,            // number of days in N-day view
  selectedRecurrenceDate: null, // for recurring events: ISO date (YYYY-MM-DD) of focused occurrence, or null for "all"
  ndayAnchorShift: 0,            // session-only offset for fixed-mode N-day blocks
  weekAnchorShift: 0,            // session-only offset for week view start
};

const listeners = {};

export function subscribe(key, callback) {
  if (!listeners[key]) listeners[key] = [];
  listeners[key].push(callback);
  // Return unsubscribe function
  return () => {
    listeners[key] = listeners[key].filter(cb => cb !== callback);
  };
}

export function get(key) {
  return data[key];
}

/**
 * Access settings. No args = full object. With key = single value with fallback.
 * @param {string} [key] - setting key
 * @param {*} [defaultValue] - fallback if key is missing/undefined
 */
export function getSettings(key, defaultValue) {
  if (key === undefined) return data.settings;
  return data.settings?.[key] ?? defaultValue;
}

export function set(key, value) {
  data[key] = value;
  if (listeners[key]) {
    for (const cb of listeners[key]) {
      try {
        cb(value);
      } catch (err) {
        console.error(`[state] Subscriber error for "${key}":`, err);
      }
    }
  }
}

/**
 * Batch-set multiple keys, then notify. Avoids redundant re-renders
 * when loading all data at once.
 */
export function batchSet(updates) {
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
        try {
          cb(data[key]);
        } catch (err) {
          console.error(`[state] Subscriber error for "${key}":`, err);
        }
      }
    }
  }
}

/**
 * Resolve an event's effective color, walking up the calendar hierarchy.
 * event.color → calendar.default_color → parent.default_color → … → DEFAULT_COLOR
 */
export function resolveEventColor(event) {
  if (event.color) return event.color;
  let calendarId = event.calendar_id;
  while (calendarId) {
    const calendar = data.calendars.find(c => c.id === calendarId);
    if (!calendar) break;
    if (calendar.default_color) return calendar.default_color;
    calendarId = calendar.parent_id;
  }
  return DEFAULT_COLOR;
}

/**
 * Resolve an event's effective reminders (event override or calendar default).
 */
export function resolveEventReminders(event) {
  if (event.reminders !== null) return event.reminders;
  if (event.calendar_id) {
    const calendar = data.calendars.find(c => c.id === event.calendar_id);
    if (calendar && calendar.default_reminders !== null) return calendar.default_reminders;
  }
  return [];
}

/**
 * Resolve a calendar's effective default duration (in minutes), walking up the
 * calendar hierarchy.  Returns the fallback (default 60) if no calendar defines one.
 */
export function resolveCalendarDuration(calendarId, fallback = 60) {
  let id = calendarId;
  while (id) {
    const calendar = data.calendars.find(c => c.id === id);
    if (!calendar) break;
    if (calendar.default_duration_minutes != null) return calendar.default_duration_minutes;
    id = calendar.parent_id;
  }
  return fallback;
}

/**
 * Check if a calendar is visible.
 *
 * Only checks the calendar's own `.visible` flag — not its ancestors.
 * The cascade in toggleCalendarVisibility() handles the common case
 * (hiding a parent sets all descendants hidden), but if a child is
 * explicitly re-shown, it should be respected.
 */
export function isCalendarVisible(calendarId) {
  if (!calendarId) return true;
  const calendar = data.calendars.find(c => c.id === calendarId);
  if (!calendar) return true;
  return calendar.visible;
}

/**
 * Get events for a date range, expanding recurring events into individual instances.
 *
 * @param {Date} rangeStart
 * @param {Date} rangeEnd
 * @param {Object} [opts]
 * @param {boolean} [opts.includeHidden=true] - include events from hidden calendars
 * @param {boolean} [opts.includeStorage=false] - include events flagged as storage
 * @returns {Array} mix of parent events and expanded recurrence instances
 */
export function getExpandedEvents(rangeStart, rangeEnd, { includeHidden = true, includeStorage = false } = {}) {
  const result = [];
  for (const event of data.events) {
    if (!includeStorage && event.extra_data?.storage) continue;
    if (!includeHidden && !isCalendarVisible(event.calendar_id)) continue;

    if (event.recurrence && event.recurrence.type) {
      const instances = expandRecurrence(event, rangeStart, rangeEnd, {
        maxInstances: getSettings('recurrence_max_instances', 500),
        weekStartDay: getSettings('week_start_day', 0),
      });
      result.push(...instances);
    } else {
      try {
        const resolved = resolveTime(event);
        if (resolved.start < rangeEnd && resolved.end > rangeStart) {
          result.push(event);
        }
      } catch {
        // Malformed event — skip
      }
    }
  }
  return result;
}

/**
 * Get visible events for a date range, expanding recurring events.
 * Convenience wrapper around getExpandedEvents that filters by calendar visibility.
 */
export function getVisibleEvents(startDate, endDate) {
  return getExpandedEvents(startDate, endDate, { includeHidden: false });
}
