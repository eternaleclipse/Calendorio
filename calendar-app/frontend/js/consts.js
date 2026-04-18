/**
 * Frontend-side constants shared across storage, extensions, and the app.
 * ES module.
 */

/** Application version (Calendorio release). */
export const APP_VERSION = '0.1.0';

/** Data format version — bumped when the on-disk schema changes. */
export const DATA_VERSION = 1;

/**
 * ID of the default "Local" group created on first install.
 * Must stay in sync with LOCAL_GROUP_ID in utils/consts.js (Node/CommonJS side).
 */
export const LOCAL_GROUP_ID = 'local-default';

/**
 * Named constants for the event defined_by field (which two of start/end/duration are stored).
 * Must stay in sync with DEFINED_BY in utils/consts.js (Node/CommonJS side).
 */
export const DEFINED_BY = Object.freeze({
  START_DURATION: ['start', 'duration'],
  START_END:      ['start', 'end'],
  END_DURATION:   ['end', 'duration'],
});

export const DATA_FILES = {
  events:             'events.json',
  groups:             'groups.json',
  settings:           'settings.json',
  deletedEvents:      'deleted/events.json',
  deletedGroups:      'deleted/groups.json',
  templates:          'templates.json',
  keyboardShortcuts:  'keyboard_shortcuts.json',
};

export const INITIAL_DATA = {
  events:        () => ({ events: [], version: DATA_VERSION }),
  groups:        () => ({ groups: [{
    id: LOCAL_GROUP_ID,
    name: 'Local',
    parent_id: null,
    path: 'Local',
    default_color: '#4a9eff',
    default_reminders: null,
    sort_order: 0,
    visible: true,
  }], version: DATA_VERSION }),
  settings:      () => ({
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
    save_last_view: true,
    save_last_date: false,
    version: DATA_VERSION,
  }),
  deletedEvents:      () => ({ events: [], version: DATA_VERSION }),
  deletedGroups:      () => ({ groups: [], version: DATA_VERSION }),
  templates:          () => ({ templates: { events: [], days: [], weeks: [] }, version: DATA_VERSION }),
  keyboardShortcuts:  () => ({ shortcuts: {}, version: DATA_VERSION }),
};

/**
 * Default field values for a new event.
 * `extra_data` is an open map for extensions to store their own per-event data.
 * Each extension writes under its own key: event.extra_data.my_ext = { ... }.
 * Extensions must handle the absence of their key gracefully.
 */
export const DEFAULT_EVENT = {
  title: '',
  group_id: LOCAL_GROUP_ID,
  start: null,
  end: null,
  duration_minutes: null,
  defined_by: DEFINED_BY.START_DURATION,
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
  extra_data: {},
};

export const DEFAULT_GROUP = {
  name: 'New Group',
  parent_id: null,
  path: '',
  default_color: '#4a9eff',
  default_reminders: null,
  sort_order: 0,
  visible: true,
};

