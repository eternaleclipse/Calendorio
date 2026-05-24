/**
 * Calendar hierarchy resolution utilities.
 *
 * Walk the calendar parent chain to resolve inherited defaults
 * (color, duration, etc.) for events and calendars.
 */

import { get } from '../state.js';
import { DEFAULT_COLOR } from './color.js';

/**
 * Resolve an event's effective color, walking up the calendar hierarchy.
 * event.color → calendar.default_color → parent.default_color → … → DEFAULT_COLOR
 */
export function resolveEventColor(event) {
  if (event.color) return event.color;
  const calendars = get('calendars');
  let calendarId = event.calendar_id;
  while (calendarId) {
    const calendar = calendars.find(c => c.id === calendarId);
    if (!calendar) break;
    if (calendar.default_color) return calendar.default_color;
    calendarId = calendar.parent_id;
  }
  return DEFAULT_COLOR;
}

/**
 * Resolve an event's effective font color, walking up the calendar hierarchy.
 * event.font_color → calendar.default_font_color → parent.default_font_color → … → null
 * Returns null when the entire chain yields null (meaning: use auto-contrast).
 */
export function resolveEventFontColor(event) {
  if (event.font_color) return event.font_color;
  const calendars = get('calendars');
  let calendarId = event.calendar_id;
  while (calendarId) {
    const calendar = calendars.find(c => c.id === calendarId);
    if (!calendar) break;
    if (calendar.default_font_color) return calendar.default_font_color;
    calendarId = calendar.parent_id;
  }
  return null;
}

/**
 * Resolve a calendar's effective default duration (in minutes), walking up the
 * calendar hierarchy.  Returns the fallback (default 60) if no calendar defines one.
 */
export function resolveCalendarDuration(calendarId, fallback = 60) {
  const calendars = get('calendars');
  let id = calendarId;
  while (id) {
    const calendar = calendars.find(c => c.id === id);
    if (!calendar) break;
    if (calendar.default_duration_minutes != null) return calendar.default_duration_minutes;
    id = calendar.parent_id;
  }
  return fallback;
}
