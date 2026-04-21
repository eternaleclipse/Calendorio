import { addDays, formatWeekRange } from '../util/date.js';
import { getSettings } from '../state.js';
import { createTimeGridView } from './time-grid-view.js';

// Session-stable anchor for fixed-window mode — computed once, never shifts at midnight
const sessionToday = new Date();
sessionToday.setHours(0, 0, 0, 0);

/**
 * Compute a stable N-day window containing anchorDate (for 'fixed' navigation mode).
 * Windows are anchored on the day the app started: [anchor, anchor+N), [anchor+N, anchor+2N), etc.
 */
function fixedWindowStart(anchorDate, numDays) {
  const today = sessionToday;
  const anchor = new Date(anchorDate);
  anchor.setHours(0, 0, 0, 0);
  const dayDiff = Math.floor((anchor - today) / 86400000);
  const windowOffset = Math.floor(dayDiff / numDays) * numDays;
  return addDays(today, windowOffset);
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
