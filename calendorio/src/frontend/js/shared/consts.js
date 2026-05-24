/**
 * Constants shared between the frontend (browser) and Node.js backend.
 * No imports — this file is the single source of truth for these values.
 * Consumed by both sides via ES module import.
 */

/** Application version (Calendorio release). */
export const APP_VERSION = '0.6.3';

/** Data format version — bumped when the on-disk schema changes. */
export const DATA_VERSION = 1;

/** ID of the default "Local" calendar created on first install. */
export const LOCAL_CALENDAR_ID = 'local-default';

/** Display name / path of the default "Local" calendar. */
export const LOCAL_CALENDAR_NAME = 'Local';

/**
 * Named constants for the event defined_by field
 * (which two of start / end / duration are authoritative).
 */
export const DEFINED_BY = Object.freeze({
  START_DURATION: ['start', 'duration'],
  START_END:      ['start', 'end'],
  END_DURATION:   ['end', 'duration'],
});

/**
 * Default field values for a new event.
 * `extra_data` is an open map for extensions to store per-event data keyed by
 * extension name. Extensions must handle the absence of their key gracefully.
 */
export const DEFAULT_EVENT = Object.freeze({
  title:             '',
  calendar_id:       LOCAL_CALENDAR_ID,
  start:             null,
  end:               null,
  duration_minutes:  null,
  defined_by:        DEFINED_BY.START_DURATION,
  start_tz:          null,
  end_tz:            null,
  all_day:           false,
  color:             null,
  font_color:        null,
  description:       '',
  location:          null,
  web_link:          null,
  reminders:         null,
  recurrence:        null,
  group_event_id:    null,
  is_break:          false,
  multi_day_display: 'inline',
  extra_data:        {},
});
