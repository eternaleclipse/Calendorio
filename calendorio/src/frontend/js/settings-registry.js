/**
 * Settings registry — single source of truth for all setting keys, defaults,
 * and UI schema.
 *
 * Adding a new setting = add one entry here. That's it.
 *
 * Each entry has:
 *   - default (required): the initial value
 * Entries inside a group() call also get tab, section, label, type, and
 * optional UI hints (options, min, max, suffix, placeholder, dependsOn).
 */

import { WEEKDAY_FULL } from './util/date.js';
import { DATA_VERSION } from './shared/consts.js';

const group = (tab, section, entries) =>
  Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, { ...v, tab, section }]));

// ── Registry ────────────────────────────────────────────────────────────────

export const SETTINGS = {

  // ── Appearance ──

  ...group('General', 'Appearance', {
    theme: {
      default: 'midnight', label: 'Theme', type: 'select',
      options: [
        { value: 'midnight', label: 'Midnight (dark)' },
        { value: 'sea', label: 'Sea' },
        { value: 'factorio', label: 'Factorio' },
        { value: 'desk', label: 'Desk (sticky notes)' },
      ],
    },
  }),

  // ── Time & Date ──

  ...group('General', 'Time & Date', {
    week_start_day: {
      default: 0, label: 'Week starts on', type: 'select',
      options: WEEKDAY_FULL.map((name, i) => ({ value: i, label: name })),
    },
    time_format: {
      default: '24h', label: 'Time format', type: 'select',
      options: [{ value: '24h', label: '24-hour (14:00)' }, { value: '12h', label: '12-hour (2:00 PM)' }],
    },
    date_format_order: {
      default: 'YYYY/MM/DD', label: 'Date order', type: 'select',
      options: [
        { value: 'YYYY/MM/DD', label: 'Year / Month / Day' },
        { value: 'DD/MM/YYYY', label: 'Day / Month / Year' },
        { value: 'MM/DD/YYYY', label: 'Month / Day / Year' },
      ],
    },
    date_format_sep: {
      default: '/', label: 'Date separator', type: 'select',
      options: [{ value: '/', label: '/ (slash)' }, { value: '-', label: '- (dash)' }, { value: '.', label: '. (dot)' }],
    },
    day_format: {
      default: 'short', label: 'Day name format', type: 'select',
      options: [{ value: 'full', label: 'Full (Monday)' }, { value: 'short', label: 'Short (Mon)' }, { value: 'narrow', label: 'Narrow (Mo)' }],
    },
    day_start_hour: { default: 7, label: 'Day starts at (hour)', type: 'number', min: 0, max: 23, suffix: ':00' },
  }),

  // ── Views ──

  ...group('General', 'Views', {
    default_view: {
      default: 'week', label: 'Default view', type: 'select',
      options: [{ value: 'day', label: 'Day' }, { value: 'nday', label: 'N-Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }],
    },
    show_nday_button:   { default: false, label: 'Show N-Day view button in header', type: 'checkbox' },
    show_saved_views:   { default: false, label: 'Show Saved Views (★) button in header', type: 'checkbox' },
    nday_count:     { default: 5, label: 'N-day view columns', type: 'number', min: 1, max: 14 },
    nday_navigation: {
      default: 'fixed', label: 'N-day arrow key behavior', type: 'select',
      options: [{ value: 'scroll', label: 'Scroll (shift window by 1 day)' }, { value: 'fixed', label: 'Fixed (move within window, jump at edges)' }],
    },
    save_last_view: { default: true,  label: 'Restore last view on startup', type: 'checkbox' },
    save_last_date: { default: false, label: 'Restore last selected day on startup', type: 'checkbox' },
    free_scroll:    { default: false, label: 'Free-scroll (extend grid past midnight)', type: 'checkbox' },
    rtl_day_order:  { default: false, label: 'RTL day order (earliest day on right)', type: 'checkbox' },
  }),

  // ── Events & Editing ──

  ...group('General', 'Events & Editing', {
    quick_edit_step_minutes:     { default: 15, label: 'Quick edit step', type: 'number', min: 1, max: 60, suffix: 'min' },
    quick_edit_shift_move: {
      default: 'week', label: 'Ctrl+Shift+Arrow move distance', type: 'select',
      options: [{ value: 'week', label: 'Always one week' }, { value: 'view', label: 'One view period' }],
    },
    event_creation_snap_minutes: { default: 15, label: 'Event creation snap grid', type: 'number', min: 1, max: 60, suffix: 'min' },
    create_to_now_snap_minutes: { default: 5,  label: 'Create-to-now snap grid', type: 'number', min: 1, max: 60, suffix: 'min' },
    default_defined_by: {
      default: 'START_DURATION', label: 'Default defined-by for new events', type: 'select',
      options: [
        { value: 'START_DURATION', label: 'Start + Duration' },
        { value: 'START_END', label: 'Start + End' },
        { value: 'END_DURATION', label: 'End + Duration' },
      ],
    },
    confirm_delete: { default: false, label: 'Confirm before deleting events', type: 'checkbox' },
    auto_close_trash_after_empty: { default: true, label: 'Close trash dialog after emptying trash', type: 'checkbox' },
    after_delete_select: {
      default: 'previous', label: 'After deleting an event, select', type: 'select',
      options: [
        { value: 'next', label: 'Next event' },
        { value: 'previous', label: 'Previous event' },
        { value: 'first_in_day', label: 'First event on same day' },
        { value: 'first_in_view', label: 'First event in view' },
        { value: 'none', label: 'Nothing (clear selection)' },
      ],
    },
    confirm_delete_custom_view: { default: true, label: 'Confirm before deleting custom views', type: 'checkbox' },
    event_nav_boundary_mode: {
      default: 'jump', label: 'At view boundary (\u2193 on last / \u2191 on first event)', type: 'select',
      options: [
        { value: 'jump', label: 'Jump to next/previous view period' },
        { value: 'stop', label: 'Stop (do nothing)' },
        { value: 'wrap', label: 'Wrap to first/last event in current view' },
      ],
    },
    auto_select_event_on_nav:   { default: true,  label: 'Auto-select first event on day/week navigation', type: 'checkbox' },
    tab_wraps_in_day:           { default: true,  label: 'Tab wraps around events in the same day', type: 'checkbox' },
    menu_wrap_navigation:       { default: false, label: 'Wrap around in menus (arrow keys cycle top \u2194 bottom)', type: 'checkbox' },
    show_timezone_selector:     { default: false, label: 'Show timezone selector in event dialog', type: 'checkbox' },
    duplicate_suffix_copy:      { default: true,  label: 'Add suffix when duplicating events', type: 'checkbox' },
    duplicate_suffix_text: {
      default: '(copy)', label: 'Duplicate suffix text', type: 'text', placeholder: '(copy)', dependsOn: 'duplicate_suffix_copy',
    },
    clipboard_in_undo_stack:    { default: true, label: 'Track clipboard paste in undo stack', type: 'checkbox' },
    break_display: {
      default: 'title', label: 'Break event display', type: 'select',
      options: [
        { value: 'title', label: 'Show event title on all segments' },
        { value: 'time', label: 'Show only time range per segment (no title)' },
      ],
    },
  }),

  // ── Calendar ──

  ...group('General', 'Calendar', {
    calendar_sort_case_sensitive: { default: false, label: 'Case-sensitive alphabetical sort', type: 'checkbox' },
  }),

  // ── Display ──

  ...group('General', 'Display', {
    description_indicator: {
      default: 'fold', label: 'Description indicator on event blocks', type: 'select',
      options: [
        { value: 'none', label: 'None (hidden)' },
        { value: 'dot', label: 'Dot (•)' },
        { value: 'lines', label: 'Lines (≡)' },
        { value: 'fold', label: 'Corner fold' },
      ],
    },
    allday_section_day_suffix:  { default: false, label: 'Show day index suffix on multi-day events (all-day section)', type: 'checkbox' },
    regular_section_day_suffix: { default: false, label: 'Show day index suffix on multi-day events (regular section)', type: 'checkbox' },
    toast_duration_ms:          { default: 3000, label: 'Toast notification duration', type: 'number', min: 500, max: 30000, suffix: 'ms' },
    zoom_fit_24h:               { default: true, label: 'Fit full day (24h) to screen', type: 'checkbox' },
    zoom_hour_height_px:        { default: 72,   label: 'Hour height (zoom, when not fitting)', type: 'number', min: 24, max: 240, suffix: 'px' },
    scroll_step_px:             { default: 200,  label: 'Scroll step (Ctrl+J/K)', type: 'number', min: 50, max: 1000, suffix: 'px' },
  }),

  // ── Search ──

  ...group('General', 'Search', {
    search_max_results:              { default: 50,   label: 'Search max results shown', type: 'number', min: 5, max: 500 },
    search_date_range_days:          { default: 7,    label: 'Search date range default (\u00b1 days)', type: 'number', min: 0, max: 365 },
    search_date_range_recurrence: {
      default: 'each', label: 'Search date range: recurring events', type: 'select',
      options: [{ value: 'each', label: 'Match each occurrence' }, { value: 'base', label: 'Match base event only' }],
    },
    search_include_hidden_calendars: { default: true,  label: 'Include hidden calendars in search results', type: 'checkbox' },
  }),

  // ── Advanced ──

  ...group('General', 'Advanced', {
    max_undo_stack:              { default: 10000, label: 'Max undo stack size', type: 'number', min: 10, max: 100000 },
    undo_age_prompt_minutes:     { default: 5,     label: 'Undo age prompt', type: 'number', min: 0, max: 1440, suffix: 'min' },
    free_scroll_hours:           { default: 30,    label: 'Free-scroll total hours', type: 'number', min: 24, max: 72, suffix: 'h' },
    event_block_min_height_px:   { default: 18,    label: 'Event block minimum height', type: 'number', min: 8, max: 60, suffix: 'px' },
    recurrence_max_instances:    { default: 500,   label: 'Recurrence max expanded instances', type: 'number', min: 50, max: 10000 },
    drag_threshold_px:           { default: 4,     label: 'Drag movement threshold', type: 'number', min: 1, max: 20, suffix: 'px' },
    time_picker_digit_timeout_ms: { default: 800,  label: 'Time picker digit entry timeout', type: 'number', min: 200, max: 3000, suffix: 'ms' },
    validation_error_timeout_ms: { default: 4000,  label: 'Validation error dismiss timeout', type: 'number', min: 1000, max: 30000, suffix: 'ms' },
    time_picker_year_min:        { default: 2000,  label: 'Time picker year range min', type: 'number', min: 1900, max: 2200 },
    time_picker_year_max:        { default: 2099,  label: 'Time picker year range max', type: 'number', min: 1900, max: 2200 },
    user_extensions_dir:         { default: '',    label: 'User extensions directory', type: 'text', placeholder: 'Path to load additional extensions from' },
  }),

  // ── Touch Input ──

  ...group('General', 'Touch Input', {
    long_press_delay_ms:           { default: 500, label: 'Long-press delay', type: 'number', min: 200, max: 1500, suffix: 'ms' },
    long_press_move_tolerance_px:  { default: 10,  label: 'Long-press move tolerance', type: 'number', min: 5, max: 30, suffix: 'px' },
    swipe_threshold_px:            { default: 50,  label: 'Swipe distance threshold', type: 'number', min: 20, max: 150, suffix: 'px' },
    swipe_max_time_ms:             { default: 500, label: 'Swipe max time', type: 'number', min: 200, max: 1000, suffix: 'ms' },
    screen_third_gestures_enabled: { default: true, label: 'Screen-third swipe regions', type: 'checkbox' },
    pull_down_action:              { default: 'palette.open', label: 'Pull-down action ID', type: 'text', placeholder: 'palette.open' },
    pull_down_threshold_px:        { default: 80,  label: 'Pull-down threshold', type: 'number', min: 30, max: 200, suffix: 'px' },
    haptic_vibration_ms:           { default: 15,  label: 'Haptic vibration on long-press', type: 'number', min: 0, max: 100, suffix: 'ms' },
    touch_input_force_enable:      { default: false, label: 'Enable touch gestures on non-Android (testing)', type: 'checkbox' },
    android_poll_interval_ms:      { default: 30000, label: 'Sync poll interval', type: 'number', min: 5000, max: 300000, suffix: 'ms' },
    bottom_bar_items: {
      default: [
        { actionId: 'event.create', icon: '+',     label: 'New' },
        { actionId: 'nav.today',    icon: '●', label: 'Today' },
        { actionId: 'view.switcher', icon: '⊞', label: 'Views' },
        { actionId: 'ui.search',    icon: '⌕', label: 'Search' },
        { actionId: 'palette.open', icon: '☰', label: 'More' },
      ],
    },
    action_toolbar_items: {
      default: [
        'undo.undo', 'undo.redo',
        'event.create', 'event.delete',
        'event.toggle-break', 'event.toggle-allday',
        'nav.today', 'nav.prev', 'nav.next',
        'event.move-later', 'event.move-earlier',
        'ui.search',
      ],
    },
  }),

  // ── Logging ──

  ...group('Logging', 'Logging', {
    log_level: {
      default: 'normal', label: 'Log level', type: 'select',
      options: [
        { value: 'off', label: 'Off \u2014 no logging' },
        { value: 'minimal', label: 'Minimal \u2014 startup, extensions' },
        { value: 'normal', label: 'Normal \u2014 + event actions, navigation' },
        { value: 'verbose', label: 'Verbose \u2014 + details, file I/O' },
        { value: 'debug', label: 'Debug \u2014 everything' },
      ],
    },
    log_dir: { default: 'logs', label: 'Log directory', type: 'text', placeholder: 'e.g. "logs" (relative to data dir) or "/abs/path"' },
  }),

  // ── Internal (no UI) ──

  saved_colors:       { default: [] },
  recent_colors:      { default: [] },
  keyboard_shortcuts: { default: {} },
  saved_views:        { default: [] },
  version:            { default: DATA_VERSION },
};

/**
 * Help text shown below specific sections in the settings dialog.
 */
export const SECTION_HELP = {
  Logging: [
    'Log files are named calendorio-YYYY-MM-DD.log (one per day).',
    'Relative paths are resolved from the data directory. Use an absolute path to write logs elsewhere.',
    'Changes to log directory take effect on next restart. Level changes take effect immediately.',
  ],
};

// ── Derived helpers ─────────────────────────────────────────────────────────

/** Get the registry default for a single setting key. */
export function getDefault(key) {
  const spec = SETTINGS[key];
  if (!spec) return undefined;
  const d = spec.default;
  if (Array.isArray(d)) return [...d];
  if (typeof d === 'object' && d !== null) return { ...d };
  return d;
}

/** Generate a flat { key: default } object for all settings (fresh copy each call). */
export function getDefaults() {
  const result = {};
  for (const key of Object.keys(SETTINGS)) result[key] = getDefault(key);
  return result;
}

/** Build the SETTINGS_SCHEMA structure consumed by settings-dialog.js. */
export function buildSchema() {
  const schema = {};
  for (const [key, spec] of Object.entries(SETTINGS)) {
    if (!spec.tab || !spec.label) continue;
    const tab = schema[spec.tab] ??= {};
    const sectionName = spec.section || spec.tab;
    const help = SECTION_HELP[sectionName];
    if (help && !tab[sectionName]) {
      tab[sectionName] = { fields: [], helpText: help };
    } else if (!tab[sectionName]) {
      tab[sectionName] = [];
    }
    const field = { key, label: spec.label, type: spec.type };
    if (spec.options)     field.options = spec.options;
    if (spec.min != null) field.min = spec.min;
    if (spec.max != null) field.max = spec.max;
    if (spec.suffix)      field.suffix = spec.suffix;
    if (spec.placeholder) field.placeholder = spec.placeholder;
    if (spec.dependsOn)   field.dependsOn = spec.dependsOn;
    const target = Array.isArray(tab[sectionName]) ? tab[sectionName] : tab[sectionName].fields;
    target.push(field);
  }
  return schema;
}
