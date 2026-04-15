import { weekNumber, formatDayHeader } from '../util/date.js';
import { createTimeGridView } from './time-grid-view.js';

/**
 * Day view -- single day column.
 */
export function createDayView(container, callbacks = {}) {
  return createTimeGridView(container, {
    getDays(anchorDate) {
      const day = new Date(anchorDate);
      day.setHours(0, 0, 0, 0);
      return [day];
    },
    getCornerLabel(anchorDate) {
      return `W${weekNumber(anchorDate)}`;
    },
    getTitle(anchorDate) {
      return formatDayHeader(anchorDate);
    },
  }, callbacks);
}
