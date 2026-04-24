import { el, clearChildren } from '../util/dom.js';
import { startOfWeek, addDays, formatWeekday, isToday, isSameDay, formatMonthYear } from '../util/date.js';
import { getContrastColor } from '../util/color.js';
import { get, set, getSettings, getVisibleEvents } from '../state.js';
import { resolveEventColor } from '../util/calendar-resolvers.js';
import { getTextDir } from '../util/rtl.js';
import { applyDecorators } from '../components/event-block.js';

const WEEKDAY_FULL   = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAY_SHORT  = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NARROW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WEEKDAY_BY_FORMAT = { full: WEEKDAY_FULL, short: WEEKDAY_SHORT, narrow: WEEKDAY_NARROW };

/**
 * Render the month view -- a grid of weeks showing event indicators.
 * Two modes: 'all' (show all events) and 'allday' (show only all-day events).
 *
 * @param {HTMLElement} container - #calendar-container
 * @param {Object} callbacks - { onEventClick, onDayClick }
 * @returns {{ update, destroy, getTitle, render }}
 */
export function createMonthView(container, callbacks = {}) {
  let currentMonth = null;
  let cellMap = new Map();
  let mode = get('monthViewMode') || 'all'; // 'all' or 'allday'

  function dateKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ── DOM builders ──────────────────────────────────────────────────────────

  function buildModeBar() {
    const toggleBar = el('div', { class: 'month-mode-bar' });
    const allBtn = el('button', {
      class: `btn month-mode-btn${mode === 'all' ? ' active' : ''}`,
      textContent: 'All Events',
      onClick: () => { mode = 'all'; set('monthViewMode', 'all'); render(); },
    });
    const alldayBtn = el('button', {
      class: `btn month-mode-btn${mode === 'allday' ? ' active' : ''}`,
      textContent: 'All-Day Only',
      onClick: () => { mode = 'allday'; set('monthViewMode', 'allday'); render(); },
    });
    toggleBar.appendChild(allBtn);
    toggleBar.appendChild(alldayBtn);
    return toggleBar;
  }

  function buildGrid(anchorDate, weekStartDay) {
    const gridStart = startOfWeek(currentMonth, weekStartDay);
    const lastDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
    const gridEndMin = startOfWeek(lastDay, weekStartDay);
    const numWeeks = Math.ceil((addDays(gridEndMin, 7) - gridStart) / (7 * 86400000));

    const grid = el('div', { class: 'month-grid' });

    // Weekday header row
    const headerRow = el('div', { class: 'month-header-row' });
    for (let i = 0; i < 7; i++) {
      const dayIdx = (weekStartDay + i) % 7;
      headerRow.appendChild(el('div', {
        class: 'month-weekday-header',
        textContent: (WEEKDAY_BY_FORMAT[getSettings('day_format', 'short')] ?? WEEKDAY_SHORT)[dayIdx],
      }));
    }
    grid.appendChild(headerRow);

    // Week rows
    for (let w = 0; w < numWeeks; w++) {
      const weekStart = addDays(gridStart, w * 7);
      const weekRow = el('div', { class: 'month-week-row', dataset: { weekStart: weekStart.toISOString() } });
      for (let d = 0; d < 7; d++) {
        const dayDate = addDays(gridStart, w * 7 + d);
        const isCurrentMonth = dayDate.getMonth() === currentMonth.getMonth();
        const today = isToday(dayDate);
        const isCurrent = isSameDay(dayDate, anchorDate);

        const cell = el('div', {
          class: [
            'month-day-cell',
            isCurrentMonth ? '' : 'other-month',
            today ? 'today' : '',
            isCurrent ? 'current-day' : '',
          ].filter(Boolean).join(' '),
          dataset: { date: dayDate.toISOString() },
        });

        const dayNum = el('div', {
          class: 'month-day-number',
          textContent: String(dayDate.getDate()),
        });
        cell.appendChild(dayNum);

        const eventsContainer = el('div', { class: 'month-day-events' });
        cell.appendChild(eventsContainer);

        const capturedDate = new Date(dayDate);
        cell.addEventListener('click', () => {
          if (callbacks.onDayClick) {
            callbacks.onDayClick(capturedDate);
          } else {
            set('currentDate', capturedDate);
            set('currentView', 'day');
          }
        });

        weekRow.appendChild(cell);
        cellMap.set(dateKey(dayDate), { cell, eventsContainer, dayDate: capturedDate });
      }
      grid.appendChild(weekRow);
    }

    return grid;
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  function render() {
    clearChildren(container);
    cellMap.clear();

    const anchorDate = get('currentDate');
    currentMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const weekStartDay = getSettings('week_start_day', 0);

    container.appendChild(buildModeBar());
    container.appendChild(buildGrid(anchorDate, weekStartDay));
    container.classList.add('month-view-container');

    populateEvents();
  }

  function populateEvents() {
    for (const { eventsContainer } of cellMap.values()) {
      clearChildren(eventsContainer);
    }

    // Use getVisibleEvents for the full month range (handles recurrence expansion)
    const gridDates = [...cellMap.values()];
    if (gridDates.length === 0) return;
    const rangeStart = new Date(gridDates[0].dayDate);
    rangeStart.setHours(0, 0, 0, 0);
    const lastDate = gridDates[gridDates.length - 1].dayDate;
    const rangeEnd = new Date(lastDate);
    rangeEnd.setHours(23, 59, 59, 999);

    const events = getVisibleEvents(rangeStart, rangeEnd);

    for (const event of events) {
      // Filter by mode
      if (mode === 'allday' && !event.all_day) continue;

      const eventStart = new Date(event.start);
      const key = dateKey(eventStart);
      const entry = cellMap.get(key);
      if (!entry) continue;

      const color = resolveEventColor(event);

      const dataset = { eventId: event.id };
      if (event._isRecurrenceInstance) {
        dataset.recurrenceDate = event._recurrenceDate;
        dataset.recurrenceIndex = String(event._recurrenceOccurrenceIndex);
      }

      const indicator = el('div', {
        class: 'month-event-indicator event-block',
        title: event.title,
        dataset,
      });

      if (event.all_day) {
        indicator.classList.add('all-day');
        indicator.textContent = event.title || '(no title)';
        indicator.dir = getTextDir(event.title);
        indicator.style.backgroundColor = color;
        indicator.style.color = getContrastColor(color);
      } else {
        const dot = el('span', {
          class: 'month-event-dot',
          style: { backgroundColor: color },
        });
        const label = el('span', {
          class: 'month-event-label',
          textContent: formatShortTime(eventStart) + ' ' + (event.title || ''),
          dir: getTextDir(event.title),
        });
        indicator.appendChild(dot);
        indicator.appendChild(label);
      }

      applyDecorators(indicator, event, { color });

      indicator.addEventListener('click', (e) => {
        e.stopPropagation();
        if (callbacks.onEventClick) callbacks.onEventClick(event, e);
      });

      entry.eventsContainer.appendChild(indicator);
    }
  }

  function update() {
    populateEvents();
  }

  function destroy() {
    cellMap.clear();
    container.classList.remove('month-view-container');
  }

  function getTitle() {
    if (!currentMonth) return '';
    return formatMonthYear(currentMonth);
  }

  render();

  return { update, destroy, getTitle, render };
}

function formatShortTime(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
