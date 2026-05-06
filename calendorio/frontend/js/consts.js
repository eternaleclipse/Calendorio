/**
 * Frontend-side constants shared across storage, extensions, and the app.
 * ES module.
 */

// APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, DEFINED_BY live in the shared
// file so the Node.js backend can import them too without duplication.
import { APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, LOCAL_CALENDAR_NAME, DEFINED_BY, DEFAULT_EVENT } from './shared/consts.js';
export { APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, LOCAL_CALENDAR_NAME, DEFINED_BY, DEFAULT_EVENT };
import { getDefaults } from './settings-registry.js';

export const DATA_FILES = {
  events:             'events.json',
  calendars:          'calendars.json',
  settings:           'settings.json',
  deletedEvents:      'deleted/events.json',
  deletedCalendars:   'deleted/calendars.json',
  templates:          'templates.json',
  keyboardShortcuts:  'keyboard_shortcuts.json',
};

export const INITIAL_DATA = {
  events:        () => ({ events: [], version: DATA_VERSION }),
  calendars:     () => ({ calendars: [{
    id: LOCAL_CALENDAR_ID,
    name: LOCAL_CALENDAR_NAME,
    parent_id: null,
    path: LOCAL_CALENDAR_NAME,
    default_color: '#4a9eff',
    default_font_color: null,
    default_duration_minutes: 60,
    default_reminders: null,
    sort_order: 0,
    visible: true,
  }], version: DATA_VERSION }),
  settings:      () => getDefaults(),
  deletedEvents:      () => ({ events: [], version: DATA_VERSION }),
  deletedCalendars:   () => ({ calendars: [], version: DATA_VERSION }),
  templates:          () => ({ templates: { events: [], days: [], weeks: [] }, version: DATA_VERSION }),
  keyboardShortcuts:  () => ({ shortcuts: {}, version: DATA_VERSION }),
};


export const DEFAULT_CALENDAR = {
  name: 'New Calendar',
  parent_id: LOCAL_CALENDAR_ID,
  path: '',
  default_color: '#4a9eff',
  default_font_color: null,
  default_duration_minutes: null,
  default_reminders: null,
  sort_order: 0,
  visible: true,
};
