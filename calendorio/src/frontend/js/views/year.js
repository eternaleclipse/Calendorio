import { el, clearChildren } from '../util/dom.js';
import { isToday } from '../util/date.js';
import { get, getSettings, getVisibleEvents } from '../state.js';
import { bus } from '../util/event-bus.js';

/**
 * Render the year view — a 4×3 grid of mini-month calendars for the current
 * year, with today highlighted and a dot under days that have events.
 *
 * Click a day to jump to its day view; click a month name to jump to that
 * month view.
 *
 * @param {HTMLElement} container - #calendar-container
 * @param {Object} callbacks - { onViewChange }
 * @returns {{ update, destroy, getTitle, render }}
 */
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_LETTERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function createYearView(container, callbacks = {}) {
  const dateKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // Set of YYYY-MM-DD strings the current year has events on.
  function buildEventDays(year) {
    const start = new Date(year, 0, 1); start.setHours(0, 0, 0, 0);
    const end = new Date(year, 11, 31); end.setHours(23, 59, 59, 999);
    const events = getVisibleEvents(start, end);
    const days = new Set();
    for (const ev of events) {
      const s = new Date(ev.start);
      const e = new Date(ev.end || ev.start);
      const cur = new Date(s); cur.setHours(0, 0, 0, 0);
      const last = new Date(e); last.setHours(0, 0, 0, 0);
      while (cur <= last) {
        days.add(dateKey(cur));
        cur.setDate(cur.getDate() + 1);
      }
    }
    return days;
  }

  function buildMiniMonth(year, monthIdx, weekStartDay, eventDays) {
    const wrap = el('div', { class: 'year-mini-month' });

    const monthDate = new Date(year, monthIdx, 1);
    const title = el('button', {
      class: 'year-mini-title',
      type: 'button',
      textContent: MONTH_NAMES[monthIdx],
      title: `Open ${MONTH_NAMES[monthIdx]} in month view`,
      onClick: () => bus.emit('navigate', { date: monthDate, view: 'month' }),
    });
    wrap.appendChild(title);

    const wkdRow = el('div', { class: 'year-mini-weekdays' });
    for (let i = 0; i < 7; i++) {
      const day = (weekStartDay + i) % 7;
      wkdRow.appendChild(el('div', { class: 'year-mini-weekday', textContent: WEEKDAY_LETTERS[day] }));
    }
    wrap.appendChild(wkdRow);

    // 6 rows × 7 cols starting from the week containing the 1st of the month.
    const cells = el('div', { class: 'year-mini-days' });
    const firstOfMonth = new Date(year, monthIdx, 1);
    const offset = (firstOfMonth.getDay() - weekStartDay + 7) % 7;
    const start = new Date(firstOfMonth);
    start.setDate(firstOfMonth.getDate() - offset);

    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const inMonth = d.getMonth() === monthIdx;
      const classes = ['year-mini-day'];
      if (!inMonth) classes.push('other-month');
      if (isToday(d)) classes.push('today');
      if (eventDays.has(dateKey(d))) classes.push('has-event');
      const dayDate = new Date(d);
      cells.appendChild(el('button', {
        class: classes.join(' '),
        type: 'button',
        textContent: String(d.getDate()),
        title: dayDate.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
        onClick: () => bus.emit('navigate', { date: dayDate, view: 'week' }),
      }));
    }
    wrap.appendChild(cells);
    return wrap;
  }

  function render() {
    clearChildren(container);
    container.classList.add('year-view-container');

    const year = get('currentDate').getFullYear();
    // Setting uses ISO ordering (0=Monday … 6=Sunday); convert to JS getDay()
    // ordering (0=Sunday … 6=Saturday) for our column math.
    const wsdIso = getSettings('week_start_day') ?? 0;
    const weekStartDay = (wsdIso + 1) % 7;
    const eventDays = buildEventDays(year);

    const view = el('div', { class: 'year-view' });
    const grid = el('div', { class: 'year-grid' });
    for (let m = 0; m < 12; m++) {
      grid.appendChild(buildMiniMonth(year, m, weekStartDay, eventDays));
    }
    view.appendChild(grid);
    container.appendChild(view);
  }

  function update() { render(); }

  function destroy() {
    container.classList.remove('year-view-container');
    clearChildren(container);
  }

  function getTitle() {
    return String(get('currentDate').getFullYear());
  }

  render();

  return { update, destroy, getTitle, render };
}
