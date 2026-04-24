import { startOfWeek, addDays, weekNumber, consecutiveDays, formatWeekRange } from '../util/date.js';
import { get } from '../state.js';
import { createTimeGridView, formatShiftLabel } from './time-grid-view.js';

/**
 * Week view -- 7 day columns starting from the configured week start day.
 * Week start can be shifted via weekAnchorShift (session-only, RAM state).
 */
export function createWeekView(container, callbacks = {}) {
  function getWeekStart(anchorDate, settings) {
    const shift = get('weekAnchorShift') || 0;
    const start = addDays(startOfWeek(anchorDate, settings.week_start_day), shift);
    return { start, shift };
  }

  return createTimeGridView(container, {
    freeScrollNav: false, // week snaps to week boundaries; day-shift doesn't make sense

    getDays(anchorDate, settings) {
      return consecutiveDays(getWeekStart(anchorDate, settings).start, 7);
    },

    getCornerLabel(anchorDate, settings) {
      const { start, shift } = getWeekStart(anchorDate, settings);
      return formatShiftLabel(`W${weekNumber(start)}`, shift);
    },

    getTitle(anchorDate, days) {
      if (days.length === 0) return '';
      return formatWeekRange(days[0]);
    },
  }, callbacks);
}
