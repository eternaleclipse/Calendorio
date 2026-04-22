import { getSettings } from '../state.js';
import { createSegmentedPicker } from './segmented-picker.js';

/**
 * Custom time picker with keyboard navigation.
 *
 * Segments: date (ordered by date_format_order setting) [hour]:[minute]
 * Arrow up/down: adjust focused segment by 1
 * Shift+up/down: adjust by 5
 * Ctrl+up/down: adjust by 15 (minutes) or 3 (months/hours)
 * Left/Right: move between segments
 *
 * @param {Object} options
 * @param {string} options.value - initial value as ISO datetime-local string (YYYY-MM-DDTHH:MM)
 * @param {string} options.id - element id
 * @param {Function} options.onChange - called with new ISO string on change
 * @returns {HTMLElement}
 */
export function createTimePicker({ value, id, onChange }) {
  let date = parseValue(value);
  const pad = (n, w) => String(n).padStart(w, '0');

  function daysInMonth(d) {
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }

  const yearMin = getSettings('time_picker_year_min', 2000);
  const yearMax = getSettings('time_picker_year_max', 2099);
  const fmtOrder = getSettings('date_format_order', 'YYYY/MM/DD');
  const fmtSep = getSettings('date_format_sep', '/');

  const dateDefs = {
    YYYY: {
      width: 4, ctrlStep: 1,
      get: () => pad(date.getFullYear(), 4),
      adjust: (d) => date.setFullYear(date.getFullYear() + d),
      setDigits: (n) => date.setFullYear(Math.max(yearMin, Math.min(yearMax, n))),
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

  const dateParts = fmtOrder.split('/');
  const dateSegments = dateParts.map((part, i) => ({
    ...dateDefs[part],
    sep: i > 0 ? fmtSep : null,
  }));

  const segments = [
    ...dateSegments,
    {
      width: 2, sep: ' ', ctrlStep: 3,
      get: () => pad(date.getHours(), 2),
      adjust: (d) => date.setHours(date.getHours() + d),
      setDigits: (n) => date.setHours(Math.max(0, Math.min(23, n))),
    },
    {
      width: 2, sep: ':', ctrlStep: 15,
      get: () => pad(date.getMinutes(), 2),
      adjust: (d) => date.setMinutes(date.getMinutes() + d),
      setDigits: (n) => date.setMinutes(Math.max(0, Math.min(59, n))),
    },
  ];

  const container = createSegmentedPicker({
    segments,
    initialFocus: 3, // default focus on hour
    className: 'time-picker',
    id,
    onChange: () => onChange?.(toISOLocal(date)),
  });

  container.setValue = (val) => { date = parseValue(val); };
  container.getValue = () => toISOLocal(date);

  return container;
}

function parseValue(str) {
  if (!str) return new Date();
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

function toISOLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}
