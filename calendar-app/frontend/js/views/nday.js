import { addDays, formatWeekRange } from '../util/date.js';
import { getSettings } from '../state.js';
import { createTimeGridView } from './time-grid-view.js';

/** Compute a stable N-day window containing anchorDate (for 'fixed' navigation mode). */
function fixedWindowStart(anchorDate, numDays) {
  const epoch = new Date(2000, 0, 1);
  const daysSinceEpoch = Math.floor((anchorDate - epoch) / 86400000);
  const windowIndex = Math.floor(daysSinceEpoch / numDays);
  return addDays(epoch, windowIndex * numDays);
}

/**
 * N-day view -- configurable number of day columns.
 * In 'scroll' mode (default): window starts at currentDate, shifts by 1 on each arrow press.
 * In 'fixed' mode: window is a stable block; arrows move within it, jump at edges.
 */
export function createNDayView(container, numDays, callbacks = {}) {
  const view = createTimeGridView(container, {
    getDays(anchorDate) {
      const mode = getSettings('nday_navigation', 'scroll');
      const start = mode === 'fixed'
        ? fixedWindowStart(anchorDate, numDays)
        : new Date(anchorDate);
      start.setHours(0, 0, 0, 0);
      const days = [];
      for (let i = 0; i < numDays; i++) days.push(addDays(start, i));
      return days;
    },
    getCornerLabel() {
      return `${numDays}d`;
    },
    getTitle(anchorDate, days) {
      if (days.length === 0) return '';
      return formatWeekRange(days[0], numDays);
    },
  }, callbacks);

  view.numDays = numDays;
  return view;
}
