import { startOfWeek, addDays, weekNumber, formatWeekRange } from '../util/date.js';
import { createTimeGridView } from './time-grid-view.js';

/**
 * Week view -- 7 day columns starting from the configured week start day.
 */
export function createWeekView(container, callbacks = {}) {
  return createTimeGridView(container, {
    freeScrollNav: false, // week snaps to week boundaries; day-shift doesn't make sense
    getDays(anchorDate, settings) {
      const weekStart = startOfWeek(anchorDate, settings.week_start_day);
      const days = [];
      for (let i = 0; i < 7; i++) days.push(addDays(weekStart, i));
      return days;
    },
    getCornerLabel(anchorDate, settings) {
      const weekStart = startOfWeek(anchorDate, settings.week_start_day);
      return `W${weekNumber(weekStart)}`;
    },
    getTitle(anchorDate, days) {
      if (days.length === 0) return '';
      return formatWeekRange(days[0]);
    },
  }, callbacks);
}
