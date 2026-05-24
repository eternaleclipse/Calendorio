import { el } from '../util/dom.js';
import { formatTime, minutesSinceMidnight } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { getContrastColor, darken } from '../util/color.js';
import { minutesToPx } from './time-grid.js';
import { getSettings } from '../state.js';
import { resolveEventColor, resolveEventFontColor } from '../util/calendar-resolvers.js';
import { getTextDir } from '../util/rtl.js';

// ── Layout thresholds ────────────────────────────────────────────────────────

const COMPACT_HEIGHT_THRESHOLD = 32; // tighter padding (title+time still need ~28px with compact padding)
const HIDE_TIME_THRESHOLD = 28;     // below this, time line doesn't fit even with compact padding
const MICRO_HEIGHT_THRESHOLD = 16;

// ── Decorator registry ────────────────────────────────────────────────────────

/**
 * Decorators are called after each event block is fully built.
 * Signature: (element: HTMLElement, event: Object, ctx: { color: string }) => void
 *
 * Register via calendar.addEventBlockDecorator(fn) from an extension.
 * Example: the event_modifiers extension uses this to apply uncertain/background classes.
 */
const decorators = [];

export function addEventBlockDecorator(fn) {
  decorators.push(fn);
}

export function applyDecorators(element, event, ctx) {
  for (const fn of decorators) {
    try {
      fn(element, event, ctx);
    } catch (e) {
      console.warn('Event block decorator error:', e);
    }
  }
}

// ── Renderers ─────────────────────────────────────────────────────────────────

/**
 * Render a single event block positioned inside a day column.
 *
 * @param {Object} event - the raw event object
 * @param {number} column - overlap column index (0-based)
 * @param {number} totalColumns - total columns in this overlap cluster
 * @param {Date} dayDate - the day this column represents
 * @param {Object} callbacks - { onClick, onDragStart }
 * @returns {HTMLElement}
 */
export function renderEventBlock(event, column, totalColumns, dayDate, callbacks = {}) {
  const resolved = resolveTime(event);
  const color = resolveEventColor(event);

  const isBreak = event._isBreak || event.is_break;
  const minHeight = isBreak ? 4 : getSettings('event_block_min_height_px');
  const { top, height, leftPercent, widthCalc, durationMinutes } =
    calcBlockPosition(resolved, column, totalColumns, dayDate, minHeight);

  const textColor = resolveEventFontColor(event) ?? getContrastColor(color);
  const tooltipTitle = event.title
    ? `${event.title}\n${formatTime(resolved.start)} \u2013 ${formatTime(resolved.end)}`
    : '';

  const dataset = { eventId: event.id };
  if (event._isRecurrenceInstance) {
    dataset.recurrenceDate = event._recurrenceDate;
    dataset.recurrenceIndex = String(event._recurrenceOccurrenceIndex);
  }

  const block = el('div', {
    class: 'event-block',
    title: tooltipTitle,
    dataset,
    style: {
      top: `${top}px`,
      height: `${height}px`,
      left: leftPercent,
      width: widthCalc,
      backgroundColor: color,
      color: textColor,
      borderLeftColor: darken(color, 0.2),
    },
  });

  applyBlockClasses(block, event);
  if (height < MICRO_HEIGHT_THRESHOLD) {
    block.classList.add('event-micro');
  } else if (height < COMPACT_HEIGHT_THRESHOLD) {
    block.classList.add('event-compact');
  }
  if (height < HIDE_TIME_THRESHOLD) {
    block.classList.add('event-time-hidden');
  }
  buildBlockContent(block, event, resolved, durationMinutes, dayDate, height);
  appendDescriptionIndicator(block, event);

  if (callbacks.onClick) {
    block.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onClick(event, e);
    });
  }

  applyGroupHoverBehavior(block, event);
  applyDecorators(block, event, { color });
  return block;
}

function calcBlockPosition(resolved, column, totalColumns, dayDate, minHeight) {
  const dayStart = new Date(dayDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayDate);
  dayEnd.setHours(23, 59, 59, 999);

  const effectiveStart = resolved.start < dayStart ? dayStart : resolved.start;
  const effectiveEnd = resolved.end > dayEnd ? dayEnd : resolved.end;

  const startMinutes = minutesSinceMidnight(effectiveStart);
  const endMinutes = minutesSinceMidnight(effectiveEnd);
  const durationMinutes = endMinutes - startMinutes;

  const gapPx = 12;
  const widthPercent = 100 / totalColumns;
  const left = column * widthPercent;
  const insetPx = totalColumns > 1 ? 2 : 0;
  const isLastColumn = column === totalColumns - 1;

  return {
    top: minutesToPx(startMinutes),
    height: Math.max(minutesToPx(durationMinutes) - 1, minHeight),
    leftPercent: `calc(${left}% + ${insetPx}px)`,
    widthCalc: `calc(${widthPercent}% - ${insetPx * 2}px${isLastColumn ? ` - ${gapPx}px` : ''})`,
    durationMinutes,
  };
}

function applyBlockClasses(block, event) {
  if (event._isBreak || event.is_break) {
    block.classList.add('break-event');
  }
  if (event._isSegment) {
    block.classList.add('event-segment');
    if (event._segmentIndex === 0) block.classList.add('segment-first');
    if (event._segmentIndex === event._totalSegments - 1) block.classList.add('segment-last');
  }
}

function buildBlockContent(block, event, resolved, durationMinutes, dayDate, height) {
  const handleSize = durationMinutes <= 30 ? 5 : 12;
  const showTopHandle = !event._isSegment || event._segmentIndex === 0;
  const showBottomHandle = !event._isSegment || event._segmentIndex === event._totalSegments - 1;
  const breakDisplay = getSettings('break_display');
  const hideTime = height < HIDE_TIME_THRESHOLD;

  if (showTopHandle) {
    block.appendChild(el('div', { class: 'resize-handle-top', style: { height: `${handleSize}px` } }));
  }
  if (!event._isSegment || breakDisplay === 'title' || event._segmentIndex === 0) {
    const titleText = (event.title || '(no title)') + multiDaySuffix(event, dayDate, 'regular_section_day_suffix');
    block.appendChild(el('div', { class: 'event-block-title', textContent: titleText, dir: getTextDir(event.title) }));
  }
  if (!hideTime) {
    block.appendChild(el('div', {
      class: 'event-block-time',
      textContent: `${formatTime(resolved.start)} \u2013 ${formatTime(resolved.end)}`,
    }));
  }
  if (showBottomHandle) {
    block.appendChild(el('div', { class: 'resize-handle-bottom', style: { height: `${handleSize}px` } }));
  }
}

function applyGroupHoverBehavior(block, event) {
  if (!event.group_event_id) return;
  block.classList.add('event-grouped');
  block.dataset.groupEventId = event.group_event_id;
  block.addEventListener('mouseenter', () => {
    document.querySelectorAll(`.event-block[data-group-event-id="${event.group_event_id}"]`)
      .forEach(b => b.classList.add('group-hover'));
  });
  block.addEventListener('mouseleave', () => {
    document.querySelectorAll('.event-block.group-hover')
      .forEach(b => b.classList.remove('group-hover'));
  });
}

// ── Description indicator ────────────────────────────────────────────────────

function appendDescriptionIndicator(block, event) {
  const style = getSettings('description_indicator');
  if (!event.description || style === 'none') return;
  const dir = getTextDir(event.title);
  block.appendChild(el('div', {
    class: `description-indicator description-indicator-${style}`,
    dataset: { dir },
  }));
}

// ── Multi-day suffix ─────────────────────────────────────────────────────────

/**
 * Compute a "(day X/Y)" suffix for multi-day events.
 * Returns empty string if the event is single-day or the setting is off.
 */
function multiDaySuffix(event, dayDate, settingKey) {
  if (!dayDate || !event.start || !event.end) return '';
  if (!getSettings(settingKey)) return '';

  const eventStart = new Date(event.start);
  const eventEnd = new Date(event.end);
  eventStart.setHours(0, 0, 0, 0);
  eventEnd.setHours(0, 0, 0, 0);
  const totalDays = Math.round((eventEnd - eventStart) / 86400000) + 1;
  if (totalDays <= 1) return '';

  const dayStart = new Date(dayDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayIndex = Math.round((dayStart - eventStart) / 86400000) + 1;
  if (dayIndex < 1 || dayIndex > totalDays) return '';

  return ` (day ${dayIndex}/${totalDays})`;
}

/**
 * Render an all-day event block.
 *
 * @param {Object} event
 * @param {Object} [callbacks]
 * @param {Date} [dayDate] - the day this block represents (for multi-day suffix)
 */
export function renderAllDayBlock(event, callbacks = {}, dayDate) {
  const color = resolveEventColor(event);
  const textColor = resolveEventFontColor(event) ?? getContrastColor(color);

  const dataset = { eventId: event.id };
  if (event._isRecurrenceInstance) {
    dataset.recurrenceDate = event._recurrenceDate;
    dataset.recurrenceIndex = String(event._recurrenceOccurrenceIndex);
  }

  const displayTitle = (event.title || '(no title)') + multiDaySuffix(event, dayDate, 'allday_section_day_suffix');

  const block = el('div', {
    class: ['event-block', 'all-day'],
    title: displayTitle,
    dataset,
    style: {
      backgroundColor: color,
      color: textColor,
      borderLeftColor: darken(color, 0.2),
    },
  }, [
    el('div', { class: 'event-block-title', textContent: displayTitle, dir: getTextDir(event.title) }),
  ]);
  appendDescriptionIndicator(block, event);

  if (event.group_event_id) {
    block.classList.add('event-grouped');
    block.dataset.groupEventId = event.group_event_id;
  }

  if (callbacks.onClick) {
    block.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onClick(event, e);
    });
  }

  applyDecorators(block, event, { color });
  return block;
}
