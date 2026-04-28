/**
 * CSS selectors for key UI elements.
 * Centralised here so spec files stay readable and refactoring is painless.
 */

export const SEL = {
  // Layout
  calendarContainer: '#calendar-container',
  headerBar:         '#header-bar',
  sidebar:           '#calendar-panel',
  modalOverlay:      '#modal-overlay',

  // Event blocks
  eventBlock:        '.event-block',
  eventBlockTitle:   '.event-block-title',
  eventBlockTime:    '.event-block-time',

  // Time grid views (day / week / n-day)
  dayColumn:         '#calendar-container .day-column',
  dayHeader:         '.day-header',
  dayHeaderDate:     '.day-header-date',
  dayHeaderToday:    '.day-header.today',
  timeGrid:          '.time-grid',
  allDayRow:         '.all-day-row',
  allDayCell:        '.all-day-cell',

  // Event dialog fields
  dialogTitle:       '#evt-title',
  dialogDesc:        '#evt-desc',
  dialogStart:       '#evt-start',
  dialogEnd:         '#evt-end',
  dialogDurH:        '#evt-dur-h',
  dialogDurM:        '#evt-dur-m',
  dialogCalendar:    '#evt-calendar',
  dialogAllDay:      '#evt-allday',
  dialogBreak:       '#evt-break',
  dialogUncertain:   '#evt-uncertain',
  dialogBackground:  '#evt-background',
  dialogRecurType:   '#evt-recur-type',
  dialogRecurInterval: '#evt-recur-interval',

  // Dialog buttons
  btnPrimary:        '.modal .btn-primary',
  btnDanger:         '.modal .btn-danger',

  // Modal
  modal:             '.modal',
  modalTitlebar:     '.modal-titlebar',
  modalBody:         '.modal-body',

  // Context menu
  contextMenu:       '.context-menu',
  contextMenuItem:   '.context-menu-item',

  // Search
  searchPanel:       '.search-panel',

  // Settings
  settingsDialog:    '.settings-dialog',

  // Toast
  toast:             '.toast',

  // Month view
  monthEventIndicator: '.month-event-indicator',

  // Saved views
  savedViewsTrigger: '.saved-views-trigger',
  savedViewsPanel:   '.saved-views-panel',
  savedViewsItem:    '.saved-views-item',

  // View switcher (reuses palette overlay)
  paletteOverlay:    '.palette-overlay',
  paletteItem:       '.palette-item',
  paletteInput:      '.palette-input',
};

/** Build a selector for a specific event by ID. */
export function eventById(id) {
  return `.event-block[data-event-id="${id}"]`;
}

/** Build a selector for a day column by ISO date string. */
export function dayColumnByDate(isoDate) {
  return `.day-column[data-date="${isoDate}"]`;
}
