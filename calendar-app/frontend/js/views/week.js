import { startOfWeek, addDays, weekNumber, formatWeekRange } from '../util/date.js';
import { get } from '../state.js';
import { createTimeGridView } from './time-grid-view.js';

/**
 * Week view -- 7 day columns starting from the configured week start day.
 * Week start can be shifted via weekAnchorShift (session-only, RAM state).
 */
export function createWeekView(container, callbacks = {}) {
  return createTimeGridView(container, {
    freeScrollNav: false, // week snaps to week boundaries; day-shift doesn't make sense
    getDays(anchorDate, settings) {
      const shift = get('weekAnchorShift') || 0;
      const weekStart = addDays(startOfWeek(anchorDate, settings.week_start_day), shift);
      const days = [];
      for (let i = 0; i < 7; i++) days.push(addDays(weekStart, i));
      return days;
    },
    getCornerLabel(anchorDate, settings) {
      const shift = get('weekAnchorShift') || 0;
      const weekStart = addDays(startOfWeek(anchorDate, settings.week_start_day), shift);
      const label = `W${weekNumber(weekStart)}`;
      if (!shift) return label;
      const sign = shift > 0 ? '+' : '';
      return `${label} <span class="shift-indicator" title="Reset shift">(${sign}${shift})</span>`;
    },
    getTitle(anchorDate, days) {
      if (days.length === 0) return '';
      return formatWeekRange(days[0]);
    },
  }, callbacks);
}
