import { el } from '../util/dom.js';
import { getSettings } from '../state.js';

/**
 * Segmented date picker with keyboard navigation.
 *
 * Three segments (year, month, day) ordered by date_format_order setting.
 * Arrow left/right: move between segments.
 * Arrow up/down: adjust focused segment by 1.
 * Shift+up/down: adjust by 5.
 * Direct digit entry supported (like the time picker).
 *
 * @param {Object} options
 * @param {Date}     options.value    - initial date
 * @param {string}   [options.id]     - element id
 * @param {Function} options.onChange  - called with new Date on change
 * @returns {HTMLElement}
 */
export function createDatePicker({ value, id, onChange }) {
  const fmtOrder = getSettings('date_format_order', 'YYYY/MM/DD');
  const fmtSep = getSettings('date_format_sep', '/');

  // Derive segment order from format: 'YYYY/MM/DD' → ['year','month','day']
  const segmentMap = { YYYY: 'year', MM: 'month', DD: 'day' };
  const segments = fmtOrder.split(fmtSep).map(p => segmentMap[p]).filter(Boolean);
  if (segments.length !== 3) segments.splice(0, segments.length, 'year', 'month', 'day');

  let focusedSegment = segments.indexOf('day'); // default focus on day
  if (focusedSegment === -1) focusedSegment = 0;
  let date = new Date(value);

  const container = el('div', { class: 'date-picker', id, tabIndex: 0 });

  const segEls = {};
  for (let i = 0; i < segments.length; i++) {
    if (i > 0) container.appendChild(el('span', { class: 'tp-sep', textContent: fmtSep }));
    const seg = segments[i];
    segEls[seg] = el('span', { class: 'tp-segment', dataset: { segment: seg } });
    segEls[seg].addEventListener('mousedown', (e) => {
      e.preventDefault();
      focusedSegment = i;
      container.focus();
      updateFocusHighlight();
    });
    container.appendChild(segEls[seg]);
  }

  updateDisplay();
  updateFocusHighlight();

  container.addEventListener('keydown', (e) => {
    const seg = segments[focusedSegment];

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusedSegment = Math.max(0, focusedSegment - 1);
      updateFocusHighlight();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusedSegment = Math.min(segments.length - 1, focusedSegment + 1);
      updateFocusHighlight();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      const dir = e.key === 'ArrowUp' ? 1 : -1;
      const step = e.shiftKey ? 5 : 1;
      adjustSegment(seg, dir * step);
      updateDisplay();
      onChange?.(new Date(date));
      return;
    }
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      handleDigitEntry(seg, parseInt(e.key));
      return;
    }
  });

  container.addEventListener('focus', () => updateFocusHighlight());
  container.addEventListener('blur', () => {
    for (const s of segments) segEls[s].classList.remove('tp-focused');
    digitBuffer = '';
  });

  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    const seg = segments[focusedSegment];
    adjustSegment(seg, e.deltaY < 0 ? 1 : -1);
    updateDisplay();
    onChange?.(new Date(date));
  }, { passive: false });

  let digitBuffer = '';
  let digitTimeout = null;

  function handleDigitEntry(seg, digit) {
    clearTimeout(digitTimeout);
    digitBuffer += String(digit);
    const maxLen = seg === 'year' ? 4 : 2;
    if (digitBuffer.length >= maxLen) {
      applyDigitBuffer(seg);
    } else {
      digitTimeout = setTimeout(() => applyDigitBuffer(seg), getSettings('time_picker_digit_timeout_ms', 800));
      segEls[seg].textContent = digitBuffer.padStart(maxLen, '_');
    }
  }

  function applyDigitBuffer(seg) {
    const num = parseInt(digitBuffer) || 0;
    digitBuffer = '';
    switch (seg) {
      case 'year': date.setFullYear(Math.max(2000, Math.min(2099, num))); break;
      case 'month': date.setMonth(Math.max(0, Math.min(11, num - 1))); break;
      case 'day': date.setDate(Math.max(1, Math.min(daysInMonth(date), num))); break;
    }
    updateDisplay();
    onChange?.(new Date(date));
  }

  function adjustSegment(seg, delta) {
    switch (seg) {
      case 'year': date.setFullYear(date.getFullYear() + delta); break;
      case 'month': date.setMonth(date.getMonth() + delta); break;
      case 'day': date.setDate(date.getDate() + delta); break;
    }
  }

  function updateDisplay() {
    const pad = (n, w) => String(n).padStart(w, '0');
    if (segEls.year) segEls.year.textContent = pad(date.getFullYear(), 4);
    if (segEls.month) segEls.month.textContent = pad(date.getMonth() + 1, 2);
    if (segEls.day) segEls.day.textContent = pad(date.getDate(), 2);
  }

  function updateFocusHighlight() {
    for (const s of segments) segEls[s].classList.remove('tp-focused');
    segEls[segments[focusedSegment]]?.classList.add('tp-focused');
  }

  function daysInMonth(d) {
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }

  container.getDate = () => new Date(date);
  return container;
}
