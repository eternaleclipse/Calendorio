import { addDays, formatWeekRange, ndayWindowStart } from '../util/date.js';
import { get, getSettings } from '../state.js';
import { createTimeGridView } from './time-grid-view.js';

/**
 * N-day view -- configurable number of day columns.
 * In 'scroll' mode (default): window starts at currentDate, shifts by 1 on each arrow press.
 * In 'fixed' mode: window is a stable block; arrows move within it, jump at edges.
 *   Block alignment can be shifted via ndayAnchorShift (session-only, RAM state).
 */
export function createNDayView(container, numDays, callbacks = {}) {
  const view = createTimeGridView(container, {
    getDays(anchorDate) {
      const mode = getSettings('nday_navigation', 'scroll');
      const shift = mode === 'fixed' ? (get('ndayAnchorShift') || 0) : 0;
      const start = mode === 'fixed'
        ? ndayWindowStart(anchorDate, numDays, shift)
        : new Date(anchorDate);
      start.setHours(0, 0, 0, 0);
      const days = [];
      for (let i = 0; i < numDays; i++) days.push(addDays(start, i));
      return days;
    },
    getCornerLabel() {
      const mode = getSettings('nday_navigation', 'scroll');
      const shift = mode === 'fixed' ? (get('ndayAnchorShift') || 0) : 0;
      if (!shift) return `${numDays}d`;
      const sign = shift > 0 ? '+' : '';
      return `${numDays}d <span class="shift-indicator" title="Reset shift">(${sign}${shift})</span>`;
    },
    getTitle(anchorDate, days) {
      if (days.length === 0) return '';
      return formatWeekRange(days[0], numDays);
    },
  }, callbacks);

  view.numDays = numDays;
  return view;
}
