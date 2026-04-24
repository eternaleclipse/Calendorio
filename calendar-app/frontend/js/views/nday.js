import { consecutiveDays, formatWeekRange, ndayWindowStart } from '../util/date.js';
import { get, getSettings } from '../state.js';
import { createTimeGridView, formatShiftLabel } from './time-grid-view.js';

/**
 * N-day view -- configurable number of day columns.
 * In 'scroll' mode (default): window starts at currentDate, shifts by 1 on each arrow press.
 * In 'fixed' mode: window is a stable block; arrows move within it, jump at edges.
 *   Block alignment can be shifted via ndayAnchorShift (session-only, RAM state).
 */
export function createNDayView(container, numDays, callbacks = {}) {
  function getNdayShift() {
    return getSettings('nday_navigation', 'scroll') === 'fixed'
      ? (get('ndayAnchorShift') || 0) : 0;
  }

  const view = createTimeGridView(container, {
    getDays(anchorDate) {
      const mode = getSettings('nday_navigation', 'scroll');
      const start = mode === 'fixed'
        ? ndayWindowStart(anchorDate, numDays, get('ndayAnchorShift') || 0)
        : anchorDate;
      return consecutiveDays(start, numDays);
    },

    getCornerLabel: () => formatShiftLabel(`${numDays}d`, getNdayShift()),

    getTitle(anchorDate, days) {
      if (days.length === 0) return '';
      return formatWeekRange(days[0], numDays);
    },
  }, callbacks);

  view.numDays = numDays;
  return view;
}
