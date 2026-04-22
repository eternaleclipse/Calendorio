import { getSettings } from '../state.js';
import { createSegmentedPicker } from './segmented-picker.js';
import { buildDateSegments } from './date-picker.js';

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

  const yearMin = getSettings('time_picker_year_min', 2000);
  const yearMax = getSettings('time_picker_year_max', 2099);

  const { segments: dateSegments } = buildDateSegments(() => date, { yearMin, yearMax });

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
    initialFocus: dateSegments.length, // default focus on hour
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
