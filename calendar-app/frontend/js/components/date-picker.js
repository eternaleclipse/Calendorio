import { getSettings } from '../state.js';
import { createSegmentedPicker } from './segmented-picker.js';
import { toDateISO } from '../util/date.js';

const pad = (n, w) => String(n).padStart(w, '0');

function daysInMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/**
 * Build ordered date segments (YYYY, MM, DD) respecting format settings.
 *
 * Returns segment definitions ordered by date_format_order, with separators
 * from date_format_sep.  Used by both createDatePicker and createTimePicker
 * so the date portion is always consistent.
 *
 * @param {Function} getDate    - returns the current mutable Date
 * @param {Object}   [opts]
 * @param {number}   [opts.yearMin=2000]
 * @param {number}   [opts.yearMax=2099]
 * @returns {{ segments: Array, dayIndex: number }}
 */
export function buildDateSegments(getDate, { yearMin = 2000, yearMax = 2099 } = {}) {
  const fmtOrder = getSettings('date_format_order', 'YYYY/MM/DD');
  const fmtSep = getSettings('date_format_sep', '/');

  const segDefs = {
    YYYY: {
      width: 4, ctrlStep: 1,
      get: () => pad(getDate().getFullYear(), 4),
      adjust: (d) => getDate().setFullYear(getDate().getFullYear() + d),
      setDigits: (n) => getDate().setFullYear(Math.max(yearMin, Math.min(yearMax, n))),
    },
    MM: {
      width: 2, ctrlStep: 3,
      get: () => pad(getDate().getMonth() + 1, 2),
      adjust: (d) => getDate().setMonth(getDate().getMonth() + d),
      setDigits: (n) => getDate().setMonth(Math.max(0, Math.min(11, n - 1))),
    },
    DD: {
      width: 2, ctrlStep: 1,
      get: () => pad(getDate().getDate(), 2),
      adjust: (d) => getDate().setDate(getDate().getDate() + d),
      setDigits: (n) => getDate().setDate(Math.max(1, Math.min(daysInMonth(getDate()), n))),
    },
  };

  // Setting values always use '/' as structural delimiter (e.g. 'DD/MM/YYYY');
  // fmtSep is the display separator (could be '-', '.', etc.)
  const parts = fmtOrder.split('/');
  return {
    segments: parts.map((part, i) => ({
      ...segDefs[part],
      sep: i > 0 ? fmtSep : null,
    })),
    dayIndex: parts.indexOf('DD'),
  };
}

/**
 * Segmented date picker with keyboard navigation.
 *
 * Three segments (year, month, day) ordered by date_format_order setting.
 * Arrow left/right: move between segments.
 * Arrow up/down: adjust focused segment by 1.
 * Shift+up/down: adjust by 5.
 * Direct digit entry supported.
 *
 * @param {Object} options
 * @param {Date}     options.value    - initial date
 * @param {string}   [options.id]     - element id
 * @param {Function} options.onChange  - called with new Date on change
 * @returns {HTMLElement}
 */
export function createDatePicker({ value, id, onChange }) {
  let date = new Date(value);

  const { segments, dayIndex } = buildDateSegments(() => date);

  const container = createSegmentedPicker({
    segments,
    initialFocus: dayIndex >= 0 ? dayIndex : 0,
    className: 'date-picker',
    id,
    onChange: () => onChange?.(new Date(date)),
  });

  container.getDate = () => new Date(date);
  container.getValue = () => toDateISO(date);
  return container;
}
