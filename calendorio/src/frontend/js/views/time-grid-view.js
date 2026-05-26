/**
 * Shared factory for time-grid views (day, N-day, week).
 *
 * All three views share the same structure: sticky headers with day names,
 * an all-day row, a time gutter, and day columns. The only differences are:
 *   - How many columns
 *   - How the date range is computed from the anchor date
 *   - What the gutter corner label shows
 *   - How the title is formatted
 *
 * This factory extracts the common rendering, update, destroy, and scroll logic.
 */

import { el, clearChildren } from '../util/dom.js';
import { addDays, formatWeekday, isToday, isSameDay } from '../util/date.js';
import { renderTimeGutter, minutesToPx } from '../components/time-grid.js';
import { createDayColumn } from '../components/day-column.js';
import { get, set, getSettings } from '../state.js';
import { bus } from '../util/event-bus.js';

/**
 * Format a corner label with an optional shift indicator.
 * Negative shifts carry their own minus in toString(), so sign is '+' or ''.
 */
export function formatShiftLabel(label, shift) {
  if (!shift) return label;
  const sign = shift > 0 ? '+' : '';
  return `${label} <span class="shift-indicator" title="Reset shift">(${sign}${shift})</span>`;
}

/**
 * Create a time-grid view.
 *
 * @param {HTMLElement} container - #calendar-container
 * @param {Object} config
 * @param {function(Date, Object): Date[]} config.getDays - given (anchorDate, settings), return array of day Dates
 * @param {function(Date, Object): string} config.getCornerLabel - gutter corner label (e.g. "W14", "3d")
 * @param {function(Date, Date[]): string} config.getTitle - view title for the header bar
 * @param {Object} callbacks - { onEventClick, onSlotClick, onAllDayClick }
 * @returns {{ update, destroy, getTitle, render }}
 */
export function createTimeGridView(container, config, callbacks = {}) {
  const dayColumns = [];
  let days = [];
  let gutterNowInterval = null;
  let freeScrollListener = null;

  // ── DOM builders ──────────────────────────────────────────────────────────

  function buildDayHeaders(displayDays, anchorDate, numDays) {
    const headersGrid = el('div', {
      class: 'day-headers',
      style: { gridTemplateColumns: `var(--time-gutter-width) repeat(${numDays}, 1fr)` },
    });
    const cornerCell = el('div', {
      class: 'day-header weeknum-corner',
      style: { borderRight: '1px solid var(--color-border)' },
      innerHTML: `<span class="day-header-weekday">${config.getCornerLabel(anchorDate, getSettings())}</span>`,
      title: 'Scroll to step weeks',
    });
    cornerCell.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const d = new Date(get('currentDate'));
      d.setDate(d.getDate() + (e.deltaY > 0 ? 7 : -7));
      bus.emit('navigate', { date: d });
    }, { passive: false });
    headersGrid.appendChild(cornerCell);
    for (const day of displayDays) {
      const isCurrent = isSameDay(day, anchorDate);
      const header = el('div', {
        class: ['day-header', isToday(day) ? 'today' : '', isCurrent ? 'current-day' : ''].filter(Boolean).join(' '),
        dataset: { date: day.toISOString() },
      }, [
        el('div', { class: 'day-header-weekday', textContent: formatWeekday(day, getSettings('day_format')) }),
        el('div', { class: 'day-header-date', textContent: String(day.getDate()) }),
      ]);
      headersGrid.appendChild(header);
    }
    return headersGrid;
  }

  function buildAllDayRow(numDays) {
    const allDayRow = el('div', {
      class: 'all-day-row',
      style: { gridTemplateColumns: `var(--time-gutter-width) repeat(${numDays}, 1fr)` },
    });
    allDayRow.appendChild(el('div', {
      class: 'all-day-cell',
      style: { borderRight: '1px solid var(--color-border)', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
      textContent: 'all-day',
    }));
    return allDayRow;
  }

  function buildTimeGrid(numDays, displayDays, anchorDate) {
    const gridWrapper = el('div', { class: 'time-grid' });
    gridWrapper.style.gridTemplateColumns = `var(--time-gutter-width) repeat(${numDays}, 1fr)`;

    const freeScroll = getSettings('free_scroll');
    const totalHours = freeScroll ? getSettings('free_scroll_hours') : 24;

    const gutter = renderTimeGutter(getSettings('time_format'), totalHours);
    gridWrapper.appendChild(gutter);

    const columnsContainer = el('div', {
      class: 'day-columns-container',
      style: { gridTemplateColumns: `repeat(${numDays}, 1fr)`, gridColumn: '2 / -1' },
    });

    for (const day of displayDays) {
      const dc = createDayColumn(day, callbacks, { totalHours });
      if (isSameDay(day, anchorDate)) {
        dc.column.classList.add('current-day');
      }
      dayColumns.push(dc);
      columnsContainer.appendChild(dc.column);
    }

    gridWrapper.appendChild(columnsContainer);
    return { gridWrapper, gutter, freeScroll };
  }

  // ── Scroll & indicators ───────────────────────────────────────────────────

  function setupScroll() {
    const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--px-per-minute'));
    const dayStartPx = getSettings('day_start_hour') * 60 * pxPerMin;
    requestAnimationFrame(() => {
      if (container._freeScrollTarget != null) {
        container.scrollTop = container._freeScrollTarget;
        container._freeScrollTarget = null;
      } else if (days.some(d => isToday(d))) {
        const now = new Date();
        const nowPx = (now.getHours() * 60 + now.getMinutes()) * pxPerMin;
        container.scrollTop = Math.max(dayStartPx, nowPx - container.clientHeight / 3);
      } else {
        container.scrollTop = dayStartPx;
      }
    });
  }

  function setupNowIndicator(gutter) {
    if (gutterNowInterval) clearInterval(gutterNowInterval);
    const hasToday = days.some(d => isToday(d));
    if (hasToday) {
      renderGutterNowLine(gutter);
      gutterNowInterval = setInterval(() => renderGutterNowLine(gutter), 60000);
    }
  }

  function setupFreeScrollNav(freeScroll) {
    if (freeScrollListener) container.removeEventListener('scroll', freeScrollListener);
    freeScrollListener = null;

    const freeScrollNav = freeScroll && config.freeScrollNav !== false;
    if (!freeScrollNav) return;

    const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--px-per-minute'));
    const midnightPx = 24 * 60 * pxPerMin;

    freeScrollListener = () => {
      const scrollBottom = container.scrollTop + container.clientHeight;
      if (scrollBottom >= midnightPx + container.clientHeight * 0.5) {
        // Scrolled well past midnight — navigate forward; show start of new day
        container.removeEventListener('scroll', freeScrollListener);
        freeScrollListener = null;
        container._freeScrollTarget = 0;
        set('currentDate', addDays(get('currentDate'), 1));
        callbacks.onFreeScrollNavigate?.();
      } else if (container.scrollTop <= 0) {
        // Scrolled to the very top — navigate backward
        container.removeEventListener('scroll', freeScrollListener);
        freeScrollListener = null;
        container._freeScrollTarget = midnightPx - container.clientHeight;
        set('currentDate', addDays(get('currentDate'), -1));
        callbacks.onFreeScrollNavigate?.();
      }
    };
    container.addEventListener('scroll', freeScrollListener);
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  function render() {
    clearChildren(container);
    dayColumns.forEach(dc => dc.destroy());
    dayColumns.length = 0;

    const anchorDate = get('currentDate');
    days = config.getDays(anchorDate, getSettings());
    const rtl = getSettings('rtl_day_order');
    const displayDays = rtl ? [...days].reverse() : days;
    const numDays = days.length;

    const headersGrid = buildDayHeaders(displayDays, anchorDate, numDays);
    const allDayRow = buildAllDayRow(numDays);
    const { gridWrapper, gutter, freeScroll } = buildTimeGrid(numDays, displayDays, anchorDate);

    // Wire all-day cells from day columns into the all-day row
    for (const dc of dayColumns) {
      allDayRow.appendChild(dc.allDayCell);
    }

    // Assemble: sticky group (headers + all-day) → time grid
    const stickyGroup = el('div', { class: 'sticky-header-group' });
    stickyGroup.appendChild(headersGrid);
    stickyGroup.appendChild(allDayRow);
    container.appendChild(stickyGroup);
    container.appendChild(gridWrapper);

    setupScroll();
    setupNowIndicator(gutter);
    setupFreeScrollNav(freeScroll);
  }

  function update() {
    for (const dc of dayColumns) {
      dc.update();
    }
  }

  function destroy() {
    if (gutterNowInterval) clearInterval(gutterNowInterval);
    if (freeScrollListener) container.removeEventListener('scroll', freeScrollListener);
    for (const dc of dayColumns) {
      dc.destroy();
    }
    dayColumns.length = 0;
  }

  function getTitle() {
    const anchorDate = get('currentDate');
    return config.getTitle(anchorDate, days);
  }

  render();

  return { update, destroy, getTitle, render };
}

/**
 * Render a small current-time badge in the time gutter.
 */
function renderGutterNowLine(gutter) {
  gutter.querySelectorAll('.gutter-now-line').forEach(el => el.remove());

  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const top = minutesToPx(minutes);
  const h = now.getHours();
  const m = now.getMinutes();
  const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  const badge = el('div', {
    class: 'gutter-now-line',
    textContent: timeStr,
    style: { top: `${top}px` },
  });
  gutter.appendChild(badge);
}
