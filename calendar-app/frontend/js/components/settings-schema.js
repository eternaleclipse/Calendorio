/**
 * Settings schema — declarative definition of all application settings.
 *
 * Structure: { tabName: { sectionName: fieldArray | { fields, helpText } } }
 *
 * Field spec:
 *   { key, label, type, options?, min?, max?, suffix?, placeholder?, default? }
 *
 * Types:
 *   - select:   dropdown with options [{ value, label }]
 *   - number:   numeric input with optional min/max clamping and suffix
 *   - checkbox: toggle
 *   - text:     text input with optional placeholder
 */

import { WEEKDAY_FULL } from '../util/date.js';

export const SETTINGS_SCHEMA = {
  'General': {
    'Time & Date': [
      { key: 'week_start_day', label: 'Week starts on', type: 'select',
        options: WEEKDAY_FULL.map((name, i) => ({ value: i, label: name })) },
      { key: 'time_format', label: 'Time format', type: 'select',
        options: [{ value: '24h', label: '24-hour (14:00)' }, { value: '12h', label: '12-hour (2:00 PM)' }] },
      { key: 'date_format_order', label: 'Date order', type: 'select',
        options: [
          { value: 'YYYY/MM/DD', label: 'Year / Month / Day' },
          { value: 'DD/MM/YYYY', label: 'Day / Month / Year' },
          { value: 'MM/DD/YYYY', label: 'Month / Day / Year' },
        ] },
      { key: 'date_format_sep', label: 'Date separator', type: 'select',
        options: [{ value: '/', label: '/ (slash)' }, { value: '-', label: '- (dash)' }, { value: '.', label: '. (dot)' }] },
      { key: 'day_format', label: 'Day name format', type: 'select',
        options: [{ value: 'full', label: 'Full (Monday)' }, { value: 'short', label: 'Short (Mon)' }, { value: 'narrow', label: 'Narrow (Mo)' }] },
      { key: 'day_start_hour', label: 'Day starts at (hour)', type: 'number', min: 0, max: 23, suffix: ':00' },
    ],
    'Views': [
      { key: 'default_view', label: 'Default view', type: 'select',
        options: [{ value: 'day', label: 'Day' }, { value: 'nday', label: 'N-Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }] },
      { key: 'nday_count', label: 'N-day view columns', type: 'number', min: 1, max: 14 },
      { key: 'nday_navigation', label: 'N-day arrow key behavior', type: 'select',
        options: [{ value: 'scroll', label: 'Scroll (shift window by 1 day)' }, { value: 'fixed', label: 'Fixed (move within window, jump at edges)' }] },
      { key: 'save_last_view', label: 'Restore last view on startup', type: 'checkbox' },
      { key: 'save_last_date', label: 'Restore last selected day on startup', type: 'checkbox' },
      { key: 'free_scroll', label: 'Free-scroll (extend grid past midnight)', type: 'checkbox' },
      { key: 'rtl_day_order', label: 'RTL day order (earliest day on right)', type: 'checkbox' },
    ],
    'Events & Editing': [
      { key: 'quick_edit_step_minutes', label: 'Quick edit step', type: 'number', min: 1, max: 60, suffix: 'min' },
      { key: 'quick_edit_shift_move', label: 'Ctrl+Shift+Arrow move distance', type: 'select',
        options: [{ value: 'week', label: 'Always one week' }, { value: 'view', label: 'One view period' }] },
      { key: 'event_creation_snap_minutes', label: 'Event creation snap grid', type: 'number', min: 1, max: 60, suffix: 'min' },
      { key: 'default_defined_by', label: 'Default defined-by for new events', type: 'select',
        options: [
          { value: 'START_DURATION', label: 'Start + Duration' },
          { value: 'START_END', label: 'Start + End' },
          { value: 'END_DURATION', label: 'End + Duration' },
        ] },
      { key: 'confirm_delete', label: 'Confirm before deleting events', type: 'checkbox' },
      { key: 'after_delete_select', label: 'After deleting an event, select', type: 'select',
        options: [
          { value: 'next', label: 'Next event' },
          { value: 'previous', label: 'Previous event' },
          { value: 'first_in_day', label: 'First event on same day' },
          { value: 'first_in_view', label: 'First event in view' },
          { value: 'none', label: 'Nothing (clear selection)' },
        ] },
      { key: 'confirm_delete_custom_view', label: 'Confirm before deleting custom views', type: 'checkbox' },
      { key: 'event_nav_boundary_mode', label: 'At view boundary (↓ on last / ↑ on first event)', type: 'select',
        options: [
          { value: 'jump', label: 'Jump to next/previous view period' },
          { value: 'stop', label: 'Stop (do nothing)' },
          { value: 'wrap', label: 'Wrap to first/last event in current view' },
        ] },
      { key: 'auto_select_event_on_nav', label: 'Auto-select first event on day/week navigation', type: 'checkbox' },
      { key: 'tab_wraps_in_day', label: 'Tab wraps around events in the same day', type: 'checkbox' },
      { key: 'menu_wrap_navigation', label: 'Wrap around in menus (arrow keys cycle top \u2194 bottom)', type: 'checkbox' },
      { key: 'show_timezone_selector', label: 'Show timezone selector in event dialog', type: 'checkbox' },
      { key: 'duplicate_suffix_copy', label: 'Add suffix when duplicating events', type: 'checkbox' },
      { key: 'duplicate_suffix_text', label: 'Duplicate suffix text', type: 'text', placeholder: '(copy)', dependsOn: 'duplicate_suffix_copy' },
      { key: 'clipboard_in_undo_stack', label: 'Track clipboard paste in undo stack', type: 'checkbox' },
      { key: 'break_display', label: 'Break event display', type: 'select',
        options: [
          { value: 'title', label: 'Show event title on all segments' },
          { value: 'time', label: 'Show only time range per segment (no title)' },
        ] },
    ],
    'Display': [
      { key: 'allday_section_day_suffix', label: 'Show day index suffix on multi-day events (all-day section)', type: 'checkbox' },
      { key: 'regular_section_day_suffix', label: 'Show day index suffix on multi-day events (regular section)', type: 'checkbox' },
      { key: 'toast_duration_ms', label: 'Toast notification duration', type: 'number', min: 500, max: 30000, suffix: 'ms' },
      { key: 'zoom_hour_height_px', label: 'Hour height (zoom)', type: 'number', min: 24, max: 240, suffix: 'px' },
      { key: 'scroll_step_px', label: 'Scroll step (Ctrl+J/K)', type: 'number', min: 50, max: 1000, suffix: 'px' },
    ],
    'Search': [
      { key: 'search_max_results', label: 'Search max results shown', type: 'number', min: 5, max: 500 },
      { key: 'search_date_range_days', label: 'Search date range default (\u00b1 days)', type: 'number', min: 0, max: 365 },
      { key: 'search_date_range_recurrence', label: 'Search date range: recurring events', type: 'select',
        options: [{ value: 'each', label: 'Match each occurrence' }, { value: 'base', label: 'Match base event only' }] },
      { key: 'search_include_hidden_calendars', label: 'Include hidden calendars in search results', type: 'checkbox' },
    ],
    'Advanced': [
      { key: 'max_undo_stack', label: 'Max undo stack size', type: 'number', min: 10, max: 100000 },
      { key: 'undo_age_prompt_minutes', label: 'Undo age prompt', type: 'number', min: 0, max: 1440, suffix: 'min' },
      { key: 'free_scroll_hours', label: 'Free-scroll total hours', type: 'number', min: 24, max: 72, suffix: 'h' },
      { key: 'event_block_min_height_px', label: 'Event block minimum height', type: 'number', min: 8, max: 60, suffix: 'px' },
      { key: 'recurrence_max_instances', label: 'Recurrence max expanded instances', type: 'number', min: 50, max: 10000 },
      { key: 'drag_threshold_px', label: 'Drag movement threshold', type: 'number', min: 1, max: 20, suffix: 'px' },
      { key: 'time_picker_digit_timeout_ms', label: 'Time picker digit entry timeout', type: 'number', min: 200, max: 3000, suffix: 'ms' },
      { key: 'validation_error_timeout_ms', label: 'Validation error dismiss timeout', type: 'number', min: 1000, max: 30000, suffix: 'ms' },
      { key: 'time_picker_year_min', label: 'Time picker year range min', type: 'number', min: 1900, max: 2200 },
      { key: 'time_picker_year_max', label: 'Time picker year range max', type: 'number', min: 1900, max: 2200 },
      { key: 'user_extensions_dir', label: 'User extensions directory', type: 'text', placeholder: 'Path to load additional extensions from' },
    ],
  },
  'Logging': {
    'Logging': {
      fields: [
        { key: 'log_level', label: 'Log level', type: 'select',
          options: [
            { value: 'off', label: 'Off \u2014 no logging' },
            { value: 'minimal', label: 'Minimal \u2014 startup, extensions' },
            { value: 'normal', label: 'Normal \u2014 + event actions, navigation' },
            { value: 'verbose', label: 'Verbose \u2014 + details, file I/O' },
            { value: 'debug', label: 'Debug \u2014 everything' },
          ] },
        { key: 'log_dir', label: 'Log directory', type: 'text', placeholder: 'e.g. "logs" (relative to data dir) or "/abs/path"' },
      ],
      helpText: [
        'Log files are named calendorio-YYYY-MM-DD.log (one per day).',
        'Relative paths are resolved from the data directory. Use an absolute path to write logs elsewhere.',
        'Changes to log directory take effect on next restart. Level changes take effect immediately.',
      ],
    },
  },
};
