import { el } from '../util/dom.js';
import { formatTime, minutesSinceMidnight } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { getContrastColor, darken } from '../util/color.js';
import { minutesToPx } from './time-grid.js';
import { state } from '../state.js';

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
  const color = state.resolveEventColor(event);

  // Clamp to this day
  const dayStart = new Date(dayDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayDate);
  dayEnd.setHours(23, 59, 59, 999);

  const effectiveStart = resolved.start < dayStart ? dayStart : resolved.start;
  const effectiveEnd = resolved.end > dayEnd ? dayEnd : resolved.end;

  const startMinutes = minutesSinceMidnight(effectiveStart);
  const endMinutes = minutesSinceMidnight(effectiveEnd);
  const durationMinutes = endMinutes - startMinutes;

  const top = minutesToPx(startMinutes);
  const height = Math.max(minutesToPx(durationMinutes), 18); // min height for visibility

  // Reserve a clickable gap on the right edge of the column, then split the rest
  const gapPx = 12;
  const usablePercent = 100; // gap is subtracted in px from the last column only
  const widthPercent = usablePercent / totalColumns;
  const leftPercent = column * widthPercent;
  const insetPx = totalColumns > 1 ? 2 : 0;
  const isLastColumn = column === totalColumns - 1;

  const textColor = getContrastColor(color);

  const tooltipTitle = event.title
    ? `${event.title}\n${formatTime(resolved.start)} \u2013 ${formatTime(resolved.end)}`
    : '';

  const block = el('div', {
    class: 'event-block',
    title: tooltipTitle,
    dataset: { eventId: event.id },
    style: {
      top: `${top}px`,
      height: `${height}px`,
      left: `calc(${leftPercent}% + ${insetPx}px)`,
      width: `calc(${widthPercent}% - ${insetPx * 2}px${isLastColumn ? ` - ${gapPx}px` : ''})`,
      backgroundColor: color,
      color: textColor,
      borderLeftColor: darken(color, 0.2),
    },
  });

  // Break event styling
  if (event._isBreak || event.is_break) {
    block.classList.add('break-event');
  }

  // Event modifiers
  if (event.uncertain) {
    block.classList.add('uncertain');
    block.style.setProperty('--uncertain-bg', color);
  }
  if (event.background) block.classList.add('background-event');

  // Segment styling
  if (event._isSegment) {
    block.classList.add('event-segment');
    if (event._segmentIndex === 0) block.classList.add('segment-first');
    if (event._segmentIndex === event._totalSegments - 1) block.classList.add('segment-last');
  }

  // Adaptive resize handles: smaller for short events so content is clickable
  // Segments only get resize handles on their outer edges
  const handleSize = durationMinutes <= 30 ? 5 : 12;
  const showTopHandle = !event._isSegment || event._segmentIndex === 0;
  const showBottomHandle = !event._isSegment || event._segmentIndex === event._totalSegments - 1;

  if (showTopHandle) {
    block.appendChild(el('div', { class: 'resize-handle-top', style: { height: `${handleSize}px` } }));
  }
  block.appendChild(el('div', { class: 'event-block-title', textContent: event.title || '(no title)' }));
  if (!event._isSegment) {
    block.appendChild(el('div', {
      class: 'event-block-time',
      textContent: `${formatTime(resolved.start)} \u2013 ${formatTime(resolved.end)}`,
    }));
  } else {
    // Show segment time range
    block.appendChild(el('div', {
      class: 'event-block-time',
      textContent: `${formatTime(resolved.start)} \u2013 ${formatTime(resolved.end)}`,
    }));
  }
  if (showBottomHandle) {
    block.appendChild(el('div', { class: 'resize-handle-bottom', style: { height: `${handleSize}px` } }));
  }

  if (callbacks.onClick) {
    block.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onClick(event, e);
    });
  }

  // Visual indicator for grouped events + hover highlight siblings
  if (event.group_event_id) {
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

  return block;
}

/**
 * Render an all-day event block.
 */
export function renderAllDayBlock(event, callbacks = {}) {
  const color = state.resolveEventColor(event);
  const textColor = getContrastColor(color);

  const block = el('div', {
    class: ['event-block', 'all-day'],
    title: event.title || '',
    dataset: { eventId: event.id },
    style: {
      backgroundColor: color,
      color: textColor,
      borderLeftColor: darken(color, 0.2),
    },
  }, [
    el('div', { class: 'event-block-title', textContent: event.title || '(no title)' }),
  ]);

  if (event.uncertain) block.classList.add('uncertain');
  if (event.background) block.classList.add('background-event');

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

  return block;
}

