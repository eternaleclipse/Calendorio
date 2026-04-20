/**
 * Settings dialog -- UI for editing settings.json.
 */

import { el } from '../util/dom.js';
import { openModal } from './modal.js';
import { get, set, getSettings } from '../state.js';
import { saveSettings } from '../storage.js';
import { getLoadedExtensions } from '../core/extensions.js';
import { setLevel } from '../util/logger.js';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Show the settings dialog.
 * @param {Function} onDone - called after saving to refresh the view
 */
export function showSettingsDialog(onDone) {
  const settings = { ...getSettings() };

  const { modal, body, close } = openModal({
    title: 'Settings',
    style: { width: '420px' },
    toggleAction: 'ui.settings',
    onKeyDown(e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const tag = e.target.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        const btns = [...tabBar.querySelectorAll('.modal-tab-btn')];
        const activeIdx = btns.findIndex(b => b.classList.contains('active'));
        const next = e.key === 'ArrowRight'
          ? (activeIdx + 1) % btns.length
          : (activeIdx - 1 + btns.length) % btns.length;
        btns[next]?.click();
      }
    },
  });

  // ── Tab bar ──
  const tabBar = el('div', { class: 'modal-tabs' });
  const generalPanel = el('div', { class: 'modal-tab-panel active' });
  const loggingPanel = el('div', { class: 'modal-tab-panel' });
  const extensionsPanel = el('div', { class: 'modal-tab-panel' });

  function makeTabBtn(label, panel) {
    const btn = el('button', { class: 'modal-tab-btn', textContent: label });
    btn.addEventListener('click', () => {
      tabBar.querySelectorAll('.modal-tab-btn').forEach(b => b.classList.remove('active'));
      modal.querySelectorAll('.modal-tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      panel.classList.add('active');
    });
    return btn;
  }

  const generalTabBtn = makeTabBtn('General', generalPanel);
  generalTabBtn.classList.add('active');
  tabBar.appendChild(generalTabBtn);
  tabBar.appendChild(makeTabBtn('Logging', loggingPanel));
  tabBar.appendChild(makeTabBtn('Extensions', extensionsPanel));
  body.appendChild(tabBar);
  body.appendChild(generalPanel);
  body.appendChild(loggingPanel);
  body.appendChild(extensionsPanel);

  // ── General tab ──

  // Week start day
  const weekStartSelect = el('select', { id: 'set-week-start' },
    WEEKDAYS.map((name, i) => el('option', { value: String(i), textContent: name }))
  );
  weekStartSelect.value = String(settings.week_start_day ?? 0);
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Week starts on' }),
    weekStartSelect,
  ]));

  // Time format
  const timeFormatSelect = el('select', { id: 'set-time-format' }, [
    el('option', { value: '24h', textContent: '24-hour (14:00)' }),
    el('option', { value: '12h', textContent: '12-hour (2:00 PM)' }),
  ]);
  timeFormatSelect.value = settings.time_format ?? '24h';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Time format' }),
    timeFormatSelect,
  ]));

  // Default view
  const defaultViewSelect = el('select', { id: 'set-default-view' }, [
    el('option', { value: 'day', textContent: 'Day' }),
    el('option', { value: 'nday', textContent: 'N-Day' }),
    el('option', { value: 'week', textContent: 'Week' }),
    el('option', { value: 'month', textContent: 'Month' }),
  ]);
  defaultViewSelect.value = settings.default_view ?? 'week';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default view' }),
    defaultViewSelect,
  ]));

  // Day start hour
  const dayStartInput = el('input', {
    type: 'number', id: 'set-day-start',
    value: String(settings.day_start_hour ?? 7),
    min: '0', max: '23',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Day starts at (hour)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      dayStartInput,
      el('span', { textContent: ':00', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // N-day count
  const ndayInput = el('input', {
    type: 'number', id: 'set-nday-count',
    value: String(settings.nday_count ?? 3),
    min: '1', max: '14',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'N-day view columns' }),
    ndayInput,
  ]));

  // Quick edit step
  const stepInput = el('input', {
    type: 'number', id: 'set-quick-step',
    value: String(settings.quick_edit_step_minutes ?? 15),
    min: '1', max: '60',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Quick edit step (minutes)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      stepInput,
      el('span', { textContent: 'min', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Event creation snap grid
  const snapInput = el('input', {
    type: 'number', id: 'set-snap-grid',
    value: String(settings.event_creation_snap_minutes ?? 15),
    min: '1', max: '60',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Event creation snap grid (minutes)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      snapInput,
      el('span', { textContent: 'min', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Free scroll
  const freeScrollCheck = el('input', { type: 'checkbox', id: 'set-free-scroll' });
  freeScrollCheck.checked = settings.free_scroll ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      freeScrollCheck,
      el('span', { textContent: 'Free-scroll (extend grid past midnight)' }),
    ]),
  ]));

  // RTL day order
  const rtlDayCheck = el('input', { type: 'checkbox', id: 'set-rtl-day-order' });
  rtlDayCheck.checked = settings.rtl_day_order ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      rtlDayCheck,
      el('span', { textContent: 'RTL day order (earliest day on right)' }),
    ]),
  ]));

  // Save last view
  const saveLastViewCheck = el('input', { type: 'checkbox', id: 'set-save-last-view' });
  saveLastViewCheck.checked = settings.save_last_view ?? true;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      saveLastViewCheck,
      el('span', { textContent: 'Restore last view on startup' }),
    ]),
  ]));

  // Save last date
  const saveLastDateCheck = el('input', { type: 'checkbox', id: 'set-save-last-date' });
  saveLastDateCheck.checked = settings.save_last_date ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      saveLastDateCheck,
      el('span', { textContent: 'Restore last selected day on startup' }),
    ]),
  ]));

  // Duplicate suffix
  const dupSuffixCheck = el('input', { type: 'checkbox', id: 'set-dup-suffix' });
  dupSuffixCheck.checked = settings.duplicate_suffix_copy !== false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      dupSuffixCheck,
      el('span', { textContent: 'Add suffix when duplicating events' }),
    ]),
  ]));

  // Duplicate suffix text
  const dupSuffixInput = el('input', {
    type: 'text', id: 'set-dup-suffix-text',
    value: settings.duplicate_suffix_text ?? '(copy)',
    style: { width: '120px' },
    placeholder: '(copy)',
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Duplicate suffix text' }),
    dupSuffixInput,
  ]));

  // Confirm on delete
  const confirmDeleteCheck = el('input', { type: 'checkbox', id: 'set-confirm-delete' });
  confirmDeleteCheck.checked = settings.confirm_delete ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      confirmDeleteCheck,
      el('span', { textContent: 'Confirm before deleting events' }),
    ]),
  ]));

  // Event navigation jumps across views
  const navJumpCheck = el('input', { type: 'checkbox', id: 'set-nav-jump' });
  navJumpCheck.checked = settings.event_nav_cross_view !== false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      navJumpCheck,
      el('span', { textContent: 'Event navigation jumps across views' }),
    ]),
  ]));

  // Auto-select first event on navigation
  const autoSelectCheck = el('input', { type: 'checkbox', id: 'set-auto-select' });
  autoSelectCheck.checked = settings.auto_select_event_on_nav !== false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      autoSelectCheck,
      el('span', { textContent: 'Auto-select first event on day/week navigation' }),
    ]),
  ]));

  // Tab wraps in day
  const tabWrapsCheck = el('input', { type: 'checkbox', id: 'set-tab-wraps' });
  tabWrapsCheck.checked = settings.tab_wraps_in_day !== false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      tabWrapsCheck,
      el('span', { textContent: 'Tab wraps around events in the same day' }),
    ]),
  ]));

  // Menu wrap navigation
  const menuWrapCheck = el('input', { type: 'checkbox', id: 'set-menu-wrap' });
  menuWrapCheck.checked = settings.menu_wrap_navigation ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      menuWrapCheck,
      el('span', { textContent: 'Wrap around in menus (arrow keys cycle top ↔ bottom)' }),
    ]),
  ]));

  // Timezone selector
  const tzSelectorCheck = el('input', { type: 'checkbox', id: 'set-tz-selector' });
  tzSelectorCheck.checked = settings.show_timezone_selector ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      tzSelectorCheck,
      el('span', { textContent: 'Show timezone selector in event dialog' }),
    ]),
  ]));

  // Default defined-by
  const definedBySelect = el('select', { id: 'set-default-defined-by' }, [
    el('option', { value: 'START_DURATION', textContent: 'Start + Duration' }),
    el('option', { value: 'START_END', textContent: 'Start + End' }),
    el('option', { value: 'END_DURATION', textContent: 'End + Duration' }),
  ]);
  definedBySelect.value = settings.default_defined_by ?? 'START_DURATION';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Default defined-by for new events' }),
    definedBySelect,
  ]));

  // Break event display
  const breakDisplaySelect = el('select', { id: 'set-break-display' }, [
    el('option', { value: 'title', textContent: 'Show event title on all segments' }),
    el('option', { value: 'time', textContent: 'Show only time range per segment (no title)' }),
  ]);
  breakDisplaySelect.value = settings.break_display ?? 'title';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Break event display' }),
    breakDisplaySelect,
  ]));

  // Date format order
  const dateOrderSelect = el('select', { id: 'set-date-order' }, [
    el('option', { value: 'YYYY/MM/DD', textContent: 'Year / Month / Day' }),
    el('option', { value: 'DD/MM/YYYY', textContent: 'Day / Month / Year' }),
    el('option', { value: 'MM/DD/YYYY', textContent: 'Month / Day / Year' }),
  ]);
  dateOrderSelect.value = settings.date_format_order ?? 'YYYY/MM/DD';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Date order' }),
    dateOrderSelect,
  ]));

  // Date separator
  const dateSepSelect = el('select', { id: 'set-date-sep' }, [
    el('option', { value: '/', textContent: '/ (slash)' }),
    el('option', { value: '-', textContent: '- (dash)' }),
    el('option', { value: '.', textContent: '. (dot)' }),
  ]);
  dateSepSelect.value = settings.date_format_sep ?? '/';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Date separator' }),
    dateSepSelect,
  ]));

  // Day name format
  const dayFormatSelect = el('select', { id: 'set-day-format' }, [
    el('option', { value: 'full', textContent: 'Full (Monday)' }),
    el('option', { value: 'short', textContent: 'Short (Mon)' }),
    el('option', { value: 'narrow', textContent: 'Narrow (Mo)' }),
  ]);
  dayFormatSelect.value = settings.day_format ?? 'short';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Day name format' }),
    dayFormatSelect,
  ]));

  // Multi-day event suffix: all-day section
  const alldaySuffixCheck = el('input', { type: 'checkbox', id: 'set-allday-suffix' });
  alldaySuffixCheck.checked = settings.allday_section_day_suffix ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      alldaySuffixCheck,
      el('span', { textContent: 'Show day index suffix on multi-day events (all-day section)' }),
    ]),
  ]));

  // Multi-day event suffix: regular section
  const regularSuffixCheck = el('input', { type: 'checkbox', id: 'set-regular-suffix' });
  regularSuffixCheck.checked = settings.regular_section_day_suffix ?? false;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      regularSuffixCheck,
      el('span', { textContent: 'Show day index suffix on multi-day events (regular section)' }),
    ]),
  ]));

  // Search max results
  const searchMaxInput = el('input', {
    type: 'number', id: 'set-search-max',
    value: String(settings.search_max_results ?? 50),
    min: '5', max: '500',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Search max results shown' }),
    searchMaxInput,
  ]));

  // Search date range default
  const searchDateRangeInput = el('input', {
    type: 'number', id: 'set-search-date-range',
    value: String(settings.search_date_range_days ?? 7),
    min: '0', max: '365',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Search date range default (± days)' }),
    searchDateRangeInput,
  ]));

  // Search date range recurrence mode
  const searchRecurrenceSelect = el('select', { id: 'set-search-recurrence' }, [
    el('option', { value: 'each', textContent: 'Match each occurrence' }),
    el('option', { value: 'base', textContent: 'Match base event only' }),
  ]);
  searchRecurrenceSelect.value = settings.search_date_range_recurrence ?? 'each';
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Search date range: recurring events' }),
    searchRecurrenceSelect,
  ]));

  // Search include hidden calendars
  const searchHiddenCheck = el('input', { type: 'checkbox', id: 'set-search-hidden' });
  searchHiddenCheck.checked = settings.search_include_hidden_calendars ?? true;
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
      searchHiddenCheck,
      el('span', { textContent: 'Include hidden calendars in search results' }),
    ]),
  ]));

  // Toast duration
  const toastInput = el('input', {
    type: 'number', id: 'set-toast-duration',
    value: String(settings.toast_duration_ms ?? 3000),
    min: '500', max: '30000',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Toast notification duration' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      toastInput,
      el('span', { textContent: 'ms', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Scroll step
  const scrollStepInput = el('input', {
    type: 'number', id: 'set-scroll-step',
    value: String(settings.scroll_step_px ?? 200),
    min: '50', max: '1000',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Scroll step (Ctrl+J/K)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      scrollStepInput,
      el('span', { textContent: 'px', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Max undo stack
  const maxUndoInput = el('input', {
    type: 'number', id: 'set-max-undo',
    value: String(settings.max_undo_stack ?? 1000),
    min: '10', max: '100000',
    style: { width: '100px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Max undo stack size' }),
    maxUndoInput,
  ]));

  // Undo age prompt
  const undoAgeInput = el('input', {
    type: 'number', id: 'set-undo-age',
    value: String(settings.undo_age_prompt_minutes ?? 2),
    min: '0', max: '1440',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Undo age prompt (minutes)' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      undoAgeInput,
      el('span', { textContent: 'min', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Free-scroll hours
  const freeScrollHoursInput = el('input', {
    type: 'number', id: 'set-free-scroll-hours',
    value: String(settings.free_scroll_hours ?? 30),
    min: '24', max: '72',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Free-scroll total hours' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      freeScrollHoursInput,
      el('span', { textContent: 'h', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Event block min height
  const minHeightInput = el('input', {
    type: 'number', id: 'set-min-height',
    value: String(settings.event_block_min_height_px ?? 18),
    min: '8', max: '60',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Event block minimum height' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      minHeightInput,
      el('span', { textContent: 'px', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Recurrence max instances
  const maxRecurrenceInput = el('input', {
    type: 'number', id: 'set-max-recurrence',
    value: String(settings.recurrence_max_instances ?? 500),
    min: '50', max: '10000',
    style: { width: '100px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Recurrence max expanded instances' }),
    maxRecurrenceInput,
  ]));

  // Drag threshold
  const dragThresholdInput = el('input', {
    type: 'number', id: 'set-drag-threshold',
    value: String(settings.drag_threshold_px ?? 4),
    min: '1', max: '20',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Drag movement threshold' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      dragThresholdInput,
      el('span', { textContent: 'px', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Time picker digit timeout
  const digitTimeoutInput = el('input', {
    type: 'number', id: 'set-digit-timeout',
    value: String(settings.time_picker_digit_timeout_ms ?? 800),
    min: '200', max: '3000',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Time picker digit entry timeout' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      digitTimeoutInput,
      el('span', { textContent: 'ms', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Validation error timeout
  const validationTimeoutInput = el('input', {
    type: 'number', id: 'set-validation-timeout',
    value: String(settings.validation_error_timeout_ms ?? 4000),
    min: '1000', max: '30000',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Validation error dismiss timeout' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      validationTimeoutInput,
      el('span', { textContent: 'ms', style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' } }),
    ]),
  ]));

  // Time picker year range
  const yearMinInput = el('input', {
    type: 'number', id: 'set-year-min',
    value: String(settings.time_picker_year_min ?? 2000),
    min: '1900', max: '2200',
    style: { width: '80px' },
  });
  const yearMaxInput = el('input', {
    type: 'number', id: 'set-year-max',
    value: String(settings.time_picker_year_max ?? 2099),
    min: '1900', max: '2200',
    style: { width: '80px' },
  });
  generalPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Time picker year range' }),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
      yearMinInput,
      el('span', { textContent: '–', style: { color: 'var(--color-text-muted)' } }),
      yearMaxInput,
    ]),
  ]));

  // ── Logging tab ──

  // Log level
  const logLevelSelect = el('select', { id: 'set-log-level' }, [
    el('option', { value: 'off', textContent: 'Off — no logging' }),
    el('option', { value: 'minimal', textContent: 'Minimal — startup, extensions' }),
    el('option', { value: 'normal', textContent: 'Normal — + event actions, navigation' }),
    el('option', { value: 'verbose', textContent: 'Verbose — + details, file I/O' }),
    el('option', { value: 'debug', textContent: 'Debug — everything' }),
  ]);
  logLevelSelect.value = settings.log_level ?? 'normal';
  loggingPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Log level' }),
    logLevelSelect,
  ]));

  // Log directory
  const logDirInput = el('input', {
    type: 'text', id: 'set-log-dir',
    value: settings.log_dir ?? 'logs',
    style: { width: '100%' },
    placeholder: 'Relative to data dir, or absolute path',
  });
  loggingPanel.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Log directory' }),
    logDirInput,
  ]));

  // Help text
  loggingPanel.appendChild(el('div', {
    class: 'form-group',
    style: { color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', lineHeight: '1.4' },
  }, [
    el('p', { textContent: 'Log files are named calendorio-YYYY-MM-DD.log (one per day).' }),
    el('p', { textContent: 'Relative paths are resolved from the data directory. Use an absolute path to write logs elsewhere.' }),
    el('p', { textContent: 'Changes to log directory take effect on next restart. Level changes take effect immediately.' }),
  ]));

  // ── Extensions tab ──

  const loadedExts = getLoadedExtensions();
  if (loadedExts.length === 0) {
    extensionsPanel.appendChild(el('div', { class: 'extensions-empty', textContent: 'No extensions loaded.' }));
  } else {
    const list = el('div', { class: 'extensions-list' });
    for (const ext of loadedExts) {
      const displayName = ext.name || '(unknown)';
      list.appendChild(el('div', { class: 'extension-row' }, [
        el('span', { class: 'extension-status', title: 'Active' }),
        el('span', { textContent: displayName }),
      ]));
    }
    extensionsPanel.appendChild(list);
  }

  // ── Actions (sticky, always shown) ──
  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Save', onClick: handleSave }),
  ]));

  async function handleSave() {
    const updated = {
      ...getSettings(),
      week_start_day: parseInt(weekStartSelect.value),
      time_format: timeFormatSelect.value,
      default_view: defaultViewSelect.value,
      day_start_hour: Math.max(0, Math.min(23, parseInt(dayStartInput.value) || 7)),
      nday_count: Math.max(1, Math.min(14, parseInt(ndayInput.value) || 3)),
      quick_edit_step_minutes: Math.max(1, Math.min(60, parseInt(stepInput.value) || 15)),
      event_creation_snap_minutes: Math.max(1, Math.min(60, parseInt(snapInput.value) || 15)),
      free_scroll: freeScrollCheck.checked,
      rtl_day_order: rtlDayCheck.checked,
      save_last_view: saveLastViewCheck.checked,
      save_last_date: saveLastDateCheck.checked,
      duplicate_suffix_copy: dupSuffixCheck.checked,
      duplicate_suffix_text: dupSuffixInput.value.trim() || '(copy)',
      confirm_delete: confirmDeleteCheck.checked,
      event_nav_cross_view: navJumpCheck.checked,
      auto_select_event_on_nav: autoSelectCheck.checked,
      tab_wraps_in_day: tabWrapsCheck.checked,
      menu_wrap_navigation: menuWrapCheck.checked,
      show_timezone_selector: tzSelectorCheck.checked,
      default_defined_by: definedBySelect.value,
      break_display: breakDisplaySelect.value,
      date_format_order: dateOrderSelect.value,
      date_format_sep: dateSepSelect.value,
      day_format: dayFormatSelect.value,
      allday_section_day_suffix: alldaySuffixCheck.checked,
      regular_section_day_suffix: regularSuffixCheck.checked,
      search_max_results: Math.max(5, Math.min(500, parseInt(searchMaxInput.value) || 50)),
      search_date_range_days: Math.max(0, Math.min(365, parseInt(searchDateRangeInput.value) || 7)),
      search_date_range_recurrence: searchRecurrenceSelect.value,
      search_include_hidden_calendars: searchHiddenCheck.checked,
      toast_duration_ms: Math.max(500, Math.min(30000, parseInt(toastInput.value) || 3000)),
      scroll_step_px: Math.max(50, Math.min(1000, parseInt(scrollStepInput.value) || 200)),
      max_undo_stack: Math.max(10, parseInt(maxUndoInput.value) || 1000),
      undo_age_prompt_minutes: Math.max(0, Math.min(1440, parseInt(undoAgeInput.value) || 2)),
      free_scroll_hours: Math.max(24, Math.min(72, parseInt(freeScrollHoursInput.value) || 30)),
      event_block_min_height_px: Math.max(8, Math.min(60, parseInt(minHeightInput.value) || 18)),
      recurrence_max_instances: Math.max(50, Math.min(10000, parseInt(maxRecurrenceInput.value) || 500)),
      drag_threshold_px: Math.max(1, Math.min(20, parseInt(dragThresholdInput.value) || 4)),
      time_picker_digit_timeout_ms: Math.max(200, Math.min(3000, parseInt(digitTimeoutInput.value) || 800)),
      validation_error_timeout_ms: Math.max(1000, Math.min(30000, parseInt(validationTimeoutInput.value) || 4000)),
      time_picker_year_min: Math.max(1900, Math.min(2200, parseInt(yearMinInput.value) || 2000)),
      time_picker_year_max: Math.max(1900, Math.min(2200, parseInt(yearMaxInput.value) || 2099)),
      log_level: logLevelSelect.value,
      log_dir: logDirInput.value.trim() || 'logs',
    };

    try {
      await saveSettings(updated);
      set('settings', updated);
      set('ndayCount', updated.nday_count);
      setLevel(updated.log_level);
      close();
      onDone?.();
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  }
}
