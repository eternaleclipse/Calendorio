import { el, clearChildren } from '../util/dom.js';
import { DEFINED_BY } from '../consts.js';
import { isSameDay, minutesSinceMidnight, toLocalISO } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { layoutOverlapping } from '../util/overlap.js';
import { renderHourLines, renderNowLine, minutesToPx } from './time-grid.js';
import { renderEventBlock, renderAllDayBlock } from './event-block.js';
import { getSettings, getVisibleEvents } from '../state.js';
import { resolveEventColor } from '../util/calendar-resolvers.js';

/**
 * Try to split a single event around overlapping break events.
 * Only applies to duration-defined events (defined_by includes 'duration').
 * Returns null if the event isn't split, or an array of segment objects.
 *
 * @param {Object} event - a resolved event with start/end as Dates
 * @param {Array} breakEvents - all break events with resolved start/end
 * @returns {Array|null} segments or null
 */
function splitEventByBreaks(event, breakEvents) {
  const db = event.defined_by;
  if (!db.includes('duration')) return null;

  const eStart = event.start.getTime();
  const eEnd = event.end.getTime();
  const overlapping = breakEvents.filter(b =>
    b.start.getTime() < eEnd && b.end.getTime() > eStart
  ).sort((a, b) => a.start.getTime() - b.start.getTime());

  if (overlapping.length === 0) return null;

  const totalDurationMs = (event.duration_minutes || ((eEnd - eStart) / 60000)) * 60000;
  let activeRemainingMs = totalDurationMs;
  let cursor = eStart;
  const rawSegments = [];

  for (const brk of overlapping) {
    const brkStart = brk.start.getTime();
    const brkEnd = brk.end.getTime();

    if (cursor < brkStart && activeRemainingMs > 0) {
      const segMs = Math.min(brkStart - cursor, activeRemainingMs);
      rawSegments.push({ segStart: new Date(cursor), segEnd: new Date(cursor + segMs) });
      activeRemainingMs -= segMs;
    }
    cursor = Math.max(cursor, brkEnd);
  }

  if (activeRemainingMs > 0) {
    rawSegments.push({ segStart: new Date(cursor), segEnd: new Date(cursor + activeRemainingMs) });
  }

  if (rawSegments.length <= 1) return null; // No actual split occurred

  return rawSegments.map((seg, i) => ({
    ...event,
    start: seg.segStart,
    end: seg.segEnd,
    duration_minutes: (seg.segEnd - seg.segStart) / 60000,
    defined_by: DEFINED_BY.START_END,
    _isSegment: true,
    _segmentIndex: i,
    _totalSegments: rawSegments.length,
    _parentId: event.id,
  }));
}

/**
 * Render thin connector lines between segments of the same split event.
 * The connector is a thin colored bar on the left edge spanning the gap.
 */
function renderSegmentConnectors(laidEvents, columnEl, dayDate) {
  const dayStart = new Date(dayDate);
  dayStart.setHours(0, 0, 0, 0);

  // Group segments by parent event ID
  const segmentGroups = new Map();
  for (const item of laidEvents) {
    if (item._isSegment && item._parentId) {
      if (!segmentGroups.has(item._parentId)) segmentGroups.set(item._parentId, []);
      segmentGroups.get(item._parentId).push(item);
    }
  }

  for (const [parentId, segments] of segmentGroups) {
    if (segments.length < 2) continue;
    segments.sort((a, b) => a._segmentIndex - b._segmentIndex);

    const color = resolveEventColor(segments[0]);
    const widthPercent = 100 / segments[0].totalColumns;
    const leftPercent = segments[0].column * widthPercent;

    // Draw a connector between each consecutive pair of segments
    for (let i = 0; i < segments.length - 1; i++) {
      const endOfSeg = segments[i].end;
      const startOfNext = segments[i + 1].start;
      const topMin = minutesSinceMidnight(endOfSeg);
      const bottomMin = minutesSinceMidnight(startOfNext);
      if (bottomMin <= topMin) continue;

      const connector = el('div', {
        class: 'segment-connector',
        style: {
          position: 'absolute',
          top: `${minutesToPx(topMin)}px`,
          height: `${minutesToPx(bottomMin - topMin)}px`,
          left: `calc(${leftPercent}%)`,
          width: '3px',
          backgroundColor: color,
          opacity: '0.5',
          zIndex: '9',
          borderRadius: '0 0 1px 1px',
          pointerEvents: 'none',
        },
      });
      columnEl.appendChild(connector);
    }
  }
}

/**
 * Partition the day's visible events into timed and all-day buckets.
 */
function partitionEvents(day) {
  const dayStart = new Date(day);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(day);
  dayEnd.setHours(23, 59, 59, 999);

  const allEvents = getVisibleEvents(dayStart, dayEnd);
  const timedEvents = [];
  const allDayEvents = [];

  for (const event of allEvents) {
    if (event.all_day || event.in_allday_row) {
      allDayEvents.push(event);
    } else {
      const resolved = resolveTime(event);
      timedEvents.push({ ...event, start: resolved.start, end: resolved.end });
    }
  }
  return { timedEvents, allDayEvents };
}

/**
 * Layout timed events with overlap detection and break-splitting.
 * Returns a flat array of visual items (events + segments + breaks)
 * each carrying column/totalColumns for positioning.
 */
function buildVisualItems(timedEvents) {
  const breakEvents = timedEvents.filter(e => e.is_break);
  const nonBreakEvents = timedEvents.filter(e => !e.is_break);

  const laid = layoutOverlapping(nonBreakEvents);

  const visualItems = [];
  for (const item of laid) {
    const segments = splitEventByBreaks(item, breakEvents);
    if (segments) {
      for (const seg of segments) {
        seg.column = item.column;
        seg.totalColumns = item.totalColumns;
        visualItems.push(seg);
      }
    } else {
      visualItems.push(item);
    }
  }

  for (const brk of breakEvents) {
    visualItems.push({ ...brk, _isBreak: true, column: 0, totalColumns: 1 });
  }

  return visualItems;
}

/**
 * Render a single day column with events.
 *
 * @param {Date} day - the date for this column
 * @param {Object} callbacks - { onEventClick, onSlotClick }
 * @returns {{ column: HTMLElement, allDayCell: HTMLElement, update: Function }}
 */
export function createDayColumn(day, callbacks = {}, opts = {}) {
  const { totalHours = 24 } = opts;
  const column = el('div', { class: 'day-column', dataset: { date: day.toISOString() } });
  const allDayCell = el('div', { class: 'all-day-cell', dataset: { date: day.toISOString() } });

  // Click on empty space in all-day row = create all-day event
  allDayCell.addEventListener('click', (e) => {
    if (e.target.closest('.event-block')) return;
    if (callbacks.onAllDayClick) {
      callbacks.onAllDayClick(day);
    }
  });

  renderHourLines(column, totalHours);

  // Click on empty space = create event at that time
  column.addEventListener('click', (e) => {
    if (e.target.closest('.event-block')) return;
    const rect = column.getBoundingClientRect();
    const y = e.clientY - rect.top + column.parentElement.scrollTop;
    const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--px-per-minute'));
    const minutes = Math.floor(y / pxPerMin);
    const snap = getSettings('event_creation_snap_minutes', 15);
    const snapped = Math.round(minutes / snap) * snap;
    if (callbacks.onSlotClick) {
      callbacks.onSlotClick(day, snapped);
    }
  });

  let nowLineEl = null;
  let nowLineInterval = null;

  function update() {
    // Remove old events, connectors, and now-line
    column.querySelectorAll('.event-block, .segment-connector, .now-line').forEach(el => el.remove());
    clearChildren(allDayCell);

    const { timedEvents, allDayEvents } = opts.eventsProvider
      ? opts.eventsProvider()
      : partitionEvents(day);
    const visualItems = buildVisualItems(timedEvents);

    for (const item of visualItems) {
      const block = renderEventBlock(item, item.column, item.totalColumns, day, {
        onClick: callbacks.onEventClick,
      });
      column.appendChild(block);
    }

    renderSegmentConnectors(visualItems, column, day);

    for (const event of allDayEvents) {
      allDayCell.appendChild(renderAllDayBlock(event, {
        onClick: callbacks.onEventClick,
      }, day));
    }

    renderNowLine(column, day);
  }

  function startNowLineUpdates() {
    // Update now line every minute
    nowLineInterval = setInterval(() => {
      column.querySelectorAll('.now-line').forEach(el => el.remove());
      renderNowLine(column, day);
    }, 60000);
  }

  function destroy() {
    if (nowLineInterval) clearInterval(nowLineInterval);
  }

  startNowLineUpdates();
  update();

  return { column, allDayCell, update, destroy };
}
