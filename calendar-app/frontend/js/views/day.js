import { startOfDay, weekNumber, formatDayHeader } from '../util/date.js';
import { createTimeGridView } from './time-grid-view.js';

/**
 * Day view -- single day column.
 */
export function createDayView(container, callbacks = {}) {
  return createTimeGridView(container, {
    getDays(anchorDate) {
      return [startOfDay(anchorDate)];
    },
    getCornerLabel(anchorDate) {
      return `W${weekNumber(anchorDate)}`;
    },
    getTitle(anchorDate) {
      return formatDayHeader(anchorDate);
    },
  }, callbacks);
}
