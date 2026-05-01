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

/**
 * Distribute active duration around break gaps, either forward from a start
 * anchor or backward from an end anchor.
 *
 * @param {Date} anchor - the fixed time boundary (start for forward, end for backward)
 * @param {number} durationMs - total active time in milliseconds
 * @param {Array<{start: Date, end: Date}>} breaks - break intervals, need not be sorted
 * @param {'forward'|'backward'} [direction='forward']
 * @returns {Array<{segStart: Date, segEnd: Date}>|null} chronological segments, or null if no splits
 */
export function computeBreakSegments(anchor, durationMs, breaks, direction = 'forward') {
  if (direction === 'backward') return _computeBackward(anchor, durationMs, breaks);
  return _computeForward(anchor, durationMs, breaks);
}

function _computeForward(start, durationMs, breaks) {
  const sorted = [...breaks].sort((a, b) => a.start.getTime() - b.start.getTime());
  let remaining = durationMs;
  let cursor = start.getTime();
  const segs = [];

  for (const brk of sorted) {
    const bs = brk.start.getTime();
    const be = brk.end.getTime();
    if (be <= cursor) continue;           // break entirely before cursor
    if (remaining <= 0) break;

    if (cursor < bs) {
      const ms = Math.min(bs - cursor, remaining);
      segs.push({ segStart: new Date(cursor), segEnd: new Date(cursor + ms) });
      remaining -= ms;
    }
    cursor = Math.max(cursor, be);
  }

  if (remaining > 0) {
    segs.push({ segStart: new Date(cursor), segEnd: new Date(cursor + remaining) });
  }
  return segs.length > 0 ? segs : null;
}

function _computeBackward(end, durationMs, breaks) {
  const sorted = [...breaks].sort((a, b) => b.end.getTime() - a.end.getTime()); // reverse
  let remaining = durationMs;
  let cursor = end.getTime();
  const segs = [];

  for (const brk of sorted) {
    const bs = brk.start.getTime();
    const be = brk.end.getTime();
    if (bs >= cursor) continue;           // break entirely after cursor
    if (remaining <= 0) break;

    if (cursor > be) {
      const ms = Math.min(cursor - be, remaining);
      segs.push({ segStart: new Date(cursor - ms), segEnd: new Date(cursor) });
      remaining -= ms;
    }
    cursor = Math.min(cursor, bs);
  }

  if (remaining > 0) {
    segs.push({ segStart: new Date(cursor - remaining), segEnd: new Date(cursor) });
  }
  if (segs.length === 0) return null;
  segs.reverse(); // return in chronological order
  return segs;
}
