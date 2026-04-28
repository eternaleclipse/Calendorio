/**
 * Frontend-side constants shared across storage, extensions, and the app.
 * ES module.
 */

// APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, DEFINED_BY live in the shared
// file so the Node.js backend can import them too without duplication.
import { APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, LOCAL_CALENDAR_NAME, DEFINED_BY, DEFAULT_EVENT } from './shared/consts.js';
export { APP_VERSION, DATA_VERSION, LOCAL_CALENDAR_ID, LOCAL_CALENDAR_NAME, DEFINED_BY, DEFAULT_EVENT };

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
    default_duration_minutes: 60,
    default_reminders: null,
    sort_order: 0,
    visible: true,
  }], version: DATA_VERSION }),
  settings:      () => ({
    week_start_day: 0,
    default_view: 'week',
    day_start_hour: 7,
    nday_count: 5,
    time_format: '24h',
    date_format_order: 'YYYY/MM/DD',
    date_format_sep: '/',
    day_format: 'short',
    quick_edit_step_minutes: 15,
    quick_edit_shift_move: 'week',
    nday_navigation: 'scroll',
    event_creation_snap_minutes: 15,
    default_defined_by: 'START_DURATION',
    free_scroll: false,
    rtl_day_order: false,
    save_last_view: true,
    save_last_date: false,
    duplicate_suffix_copy: true,
    duplicate_suffix_text: '(copy)',
    clipboard_in_undo_stack: false,
    after_delete_select: 'previous',
    confirm_delete: false,
    confirm_delete_custom_view: true,
    event_nav_boundary_mode: 'jump',
    auto_select_event_on_nav: true,
    tab_wraps_in_day: true,
    show_timezone_selector: false,
    break_display: 'title',
    allday_section_day_suffix: false,
    regular_section_day_suffix: false,
    max_undo_stack: 10000,
    search_max_results: 50,
    search_date_range_days: 7,
    search_date_range_recurrence: 'each',
    search_include_hidden_calendars: true,
    toast_duration_ms: 3000,
    scroll_step_px: 200,
    free_scroll_hours: 30,
    event_block_min_height_px: 18,
    recurrence_max_instances: 500,
    menu_wrap_navigation: false,
    drag_threshold_px: 4,
    time_picker_digit_timeout_ms: 800,
    time_picker_year_min: 2000,
    time_picker_year_max: 2099,
    validation_error_timeout_ms: 4000,
    undo_age_prompt_minutes: 5,
    saved_colors: [],
    recent_colors: [],
    keyboard_shortcuts: {},
    saved_views: [],
    zoom_hour_height_px: 72,
    user_extensions_dir: '',
    log_level: 'normal',
    log_dir: 'logs',
    version: DATA_VERSION,
  }),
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
  default_duration_minutes: null,
  default_reminders: null,
  sort_order: 0,
  visible: true,
};
