import { getSettings } from '../state.js';
import { createSegmentedPicker } from './segmented-picker.js';
import { toDateISO } from '../util/date.js';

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
  const pad = (n, w) => String(n).padStart(w, '0');

  function daysInMonth(d) {
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }

  const fmtOrder = getSettings('date_format_order', 'YYYY/MM/DD');
  const fmtSep = getSettings('date_format_sep', '/');

  // Build segment definitions in the user's preferred order
  const segDefs = {
    YYYY: {
      width: 4, ctrlStep: 1,
      get: () => pad(date.getFullYear(), 4),
      adjust: (d) => date.setFullYear(date.getFullYear() + d),
      setDigits: (n) => date.setFullYear(Math.max(2000, Math.min(2099, n))),
    },
    MM: {
      width: 2, ctrlStep: 3,
      get: () => pad(date.getMonth() + 1, 2),
      adjust: (d) => date.setMonth(date.getMonth() + d),
      setDigits: (n) => date.setMonth(Math.max(0, Math.min(11, n - 1))),
    },
    DD: {
      width: 2, ctrlStep: 1,
      get: () => pad(date.getDate(), 2),
      adjust: (d) => date.setDate(date.getDate() + d),
      setDigits: (n) => date.setDate(Math.max(1, Math.min(daysInMonth(date), n))),
    },
  };

  const parts = fmtOrder.split(fmtSep);
  const segments = parts.map((part, i) => ({
    ...segDefs[part],
    sep: i > 0 ? fmtSep : null,
  }));

  // Default focus on day segment
  const dayIdx = parts.indexOf('DD');

  const container = createSegmentedPicker({
    segments,
    initialFocus: dayIdx >= 0 ? dayIdx : 0,
    className: 'date-picker',
    id,
    onChange: () => onChange?.(new Date(date)),
  });

  container.getDate = () => new Date(date);
  container.getValue = () => toDateISO(date);
  return container;
}
