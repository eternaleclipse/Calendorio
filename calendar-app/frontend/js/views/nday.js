import { addDays, formatWeekRange } from '../util/date.js';
import { createTimeGridView } from './time-grid-view.js';

/**
 * N-day view -- configurable number of day columns anchored to currentDate.
 */
export function createNDayView(container, numDays, callbacks = {}) {
  const view = createTimeGridView(container, {
    getDays(anchorDate) {
      const start = new Date(anchorDate);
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
