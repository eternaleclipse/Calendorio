import { el, clearChildren } from '../util/dom.js';

/**
 * Render the time gutter (left column with hour labels).
 * @param {string} timeFormat - '24h' or '12h'
 * @param {number} totalHours - number of hours to display (default 24, 30 for free-scroll)
 * @returns {HTMLElement}
 */
export function renderTimeGutter(timeFormat = '24h', totalHours = 24) {
  const gutter = el('div', { class: 'time-gutter' });
  for (let hour = 0; hour < totalHours; hour++) {
    const displayHour = hour % 24;
    let label;
    if (timeFormat === '12h') {
      const ampm = displayHour >= 12 ? 'PM' : 'AM';
      const h = displayHour % 12 || 12;
      label = `${h} ${ampm}`;
    } else {
      label = `${String(displayHour).padStart(2, '0')}:00`;
    }
    const gutterLabel = el('div', { class: 'time-gutter-label', textContent: label });
    if (hour >= 24) gutterLabel.classList.add('overflow-hour');
    gutter.appendChild(gutterLabel);
  }
  return gutter;
}

/**
 * Render hour and half-hour lines inside a day column.
 * @param {HTMLElement} column
 * @param {number} totalHours - number of hours to render (default 24)
 */
export function renderHourLines(column, totalHours = 24) {
  const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
    .getPropertyValue('--px-per-minute'));

  for (let hour = 0; hour < totalHours; hour++) {
    const top = hour * 60 * pxPerMin;
    const line = el('div', {
      class: 'hour-line',
      style: { top: `${top}px` },
    });
    if (hour === 24) line.classList.add('midnight-line');
    column.appendChild(line);
    if (hour < totalHours - 1) {
      column.appendChild(el('div', {
        class: 'half-hour-line',
        style: { top: `${top + 30 * pxPerMin}px` },
      }));
    }
  }
}

/**
 * Render the "now" line indicator in a day column.
 * @param {HTMLElement} column
 * @param {Date} day - the day this column represents
 */
export function renderNowLine(column, day) {
  const now = new Date();
  if (now.toDateString() !== day.toDateString()) return null;

  const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
    .getPropertyValue('--px-per-minute'));
  const minutes = now.getHours() * 60 + now.getMinutes();
  const top = minutes * pxPerMin;

  const line = el('div', {
    class: 'now-line',
    style: { top: `${top}px` },
  });
  column.appendChild(line);
  return line;
}

/**
 * Convert a y-pixel position to minutes since midnight.
 */
export function pxToMinutes(px) {
  const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
    .getPropertyValue('--px-per-minute'));
  return px / pxPerMin;
}

/**
 * Convert minutes since midnight to px.
 */
export function minutesToPx(minutes) {
  const pxPerMin = parseFloat(getComputedStyle(document.documentElement)
    .getPropertyValue('--px-per-minute'));
  return minutes * pxPerMin;
}
