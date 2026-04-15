/**
 * 2-of-3 time resolution: given any two of {start, end, duration_minutes},
 * compute the third.
 *
 * @param {Object} event - must have start, end, duration_minutes, defined_by
 * @returns {Object} - { start: Date, end: Date, duration_minutes: number }
 */
export function resolveTime(event) {
  const [a, b] = event.defined_by;
  const defined = new Set([a, b]);

  if (defined.has('start') && defined.has('end')) {
    const start = new Date(event.start);
    const end = new Date(event.end);
    const duration_minutes = (end - start) / 60000;
    return { start, end, duration_minutes };
  }

  if (defined.has('start') && defined.has('duration')) {
    const start = new Date(event.start);
    const duration_minutes = event.duration_minutes;
    const end = new Date(start.getTime() + duration_minutes * 60000);
    return { start, end, duration_minutes };
  }

  if (defined.has('end') && defined.has('duration')) {
    const end = new Date(event.end);
    const duration_minutes = event.duration_minutes;
    const start = new Date(end.getTime() - duration_minutes * 60000);
    return { start, end, duration_minutes };
  }

  throw new Error(`Invalid defined_by: [${event.defined_by}]. Must be two of: start, end, duration`);
}

/**
 * Snap a Date to the nearest N-minute increment.
 * @param {Date} date
 * @param {number} snapMinutes - e.g. 15
 * @returns {Date}
 */
export function snapToGrid(date, snapMinutes = 15) {
  const ms = snapMinutes * 60000;
  const snapped = new Date(Math.round(date.getTime() / ms) * ms);
  return snapped;
}

/**
 * Compute new event times after a drag-move (preserves duration).
 * @param {Object} resolved - { start, end, duration_minutes } from resolveTime
 * @param {number} deltaMinutes - how many minutes to shift
 * @returns {Object} - { start: Date, end: Date, duration_minutes }
 */
export function applyMove(resolved, deltaMinutes) {
  const delta = deltaMinutes * 60000;
  return {
    start: new Date(resolved.start.getTime() + delta),
    end: new Date(resolved.end.getTime() + delta),
    duration_minutes: resolved.duration_minutes,
  };
}

/**
 * Compute new event times after resizing the start edge (end stays fixed).
 * @param {Object} resolved - from resolveTime
 * @param {Date} newStart
 * @returns {Object} - { start, end, duration_minutes }
 */
export function applyResizeStart(resolved, newStart) {
  const end = resolved.end;
  const duration_minutes = (end - newStart) / 60000;
  return {
    start: newStart,
    end,
    duration_minutes: Math.max(duration_minutes, 0),
  };
}

/**
 * Compute new event times after resizing the end edge (start stays fixed).
 * @param {Object} resolved - from resolveTime
 * @param {Date} newEnd
 * @returns {Object} - { start, end, duration_minutes }
 */
export function applyResizeEnd(resolved, newEnd) {
  const start = resolved.start;
  const duration_minutes = (newEnd - start) / 60000;
  return {
    start,
    end: newEnd,
    duration_minutes: Math.max(duration_minutes, 0),
  };
}
