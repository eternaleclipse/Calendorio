import { el } from '../util/dom.js';

/**
 * Custom time picker with keyboard navigation.
 *
 * Segments: [year]-[month]-[day] [hour]:[minute]
 * Arrow up/down: adjust focused segment by 1
 * Shift+up/down: adjust by 5
 * Ctrl+up/down: adjust by 15 (minutes) or 3 (months)
 * Left/Right: move between segments
 *
 * @param {Object} options
 * @param {string} options.value - initial value as ISO datetime-local string (YYYY-MM-DDTHH:MM)
 * @param {string} options.id - element id
 * @param {Function} options.onChange - called with new ISO string on change
 * @returns {HTMLElement}
 */
export function createTimePicker({ value, id, onChange }) {
  const segments = ['year', 'month', 'day', 'hour', 'minute'];
  let focusedSegment = 3; // default focus on hour
  let date = parseValue(value);

  const container = el('div', { class: 'time-picker', id, tabIndex: 0 });

  const segEls = {};
  const sep = (text) => el('span', { class: 'tp-sep', textContent: text });

  segEls.year = el('span', { class: 'tp-segment', dataset: { segment: 'year' } });
  segEls.month = el('span', { class: 'tp-segment', dataset: { segment: 'month' } });
  segEls.day = el('span', { class: 'tp-segment', dataset: { segment: 'day' } });
  segEls.hour = el('span', { class: 'tp-segment', dataset: { segment: 'hour' } });
  segEls.minute = el('span', { class: 'tp-segment', dataset: { segment: 'minute' } });

  container.appendChild(segEls.year);
  container.appendChild(sep('-'));
  container.appendChild(segEls.month);
  container.appendChild(sep('-'));
  container.appendChild(segEls.day);
  container.appendChild(sep(' '));
  container.appendChild(segEls.hour);
  container.appendChild(sep(':'));
  container.appendChild(segEls.minute);

  updateDisplay();
  updateFocusHighlight();

  // Click on a segment to focus it
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    segEls[seg].addEventListener('mousedown', (e) => {
      e.preventDefault();
      focusedSegment = i;
      container.focus();
      updateFocusHighlight();
    });
  }

  container.addEventListener('keydown', (e) => {
    const seg = segments[focusedSegment];

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusedSegment = Math.max(0, focusedSegment - 1);
      updateFocusHighlight();
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'Tab' && !e.shiftKey) {
      if (e.key === 'Tab' && focusedSegment === segments.length - 1) return; // let tab leave
      e.preventDefault();
      focusedSegment = Math.min(segments.length - 1, focusedSegment + 1);
      updateFocusHighlight();
      return;
    }
    if (e.key === 'Tab' && e.shiftKey) {
      if (focusedSegment === 0) return; // let shift-tab leave
      e.preventDefault();
      focusedSegment = Math.max(0, focusedSegment - 1);
      updateFocusHighlight();
      return;
    }

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      const dir = e.key === 'ArrowUp' ? 1 : -1;
      let step = 1;
      if (e.ctrlKey) step = seg === 'minute' ? 15 : seg === 'hour' ? 3 : seg === 'month' ? 3 : 1;
      else if (e.shiftKey) step = 5;

      adjustSegment(seg, dir * step);
      updateDisplay();
      emitChange();
      return;
    }

    // Direct number entry
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      handleDigitEntry(seg, parseInt(e.key));
      return;
    }
  });

  container.addEventListener('focus', () => {
    updateFocusHighlight();
  });

  container.addEventListener('blur', () => {
    for (const s of segments) {
      segEls[s].classList.remove('tp-focused');
    }
    digitBuffer = '';
  });

  // Scroll wheel support
  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    const seg = segments[focusedSegment];
    const dir = e.deltaY < 0 ? 1 : -1;
    adjustSegment(seg, dir);
    updateDisplay();
    emitChange();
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
      // Auto-apply after a short delay
      digitTimeout = setTimeout(() => applyDigitBuffer(seg), 800);
      // Show partial entry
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
      case 'hour': date.setHours(Math.max(0, Math.min(23, num))); break;
      case 'minute': date.setMinutes(Math.max(0, Math.min(59, num))); break;
    }

    updateDisplay();
    emitChange();

    // Auto-advance to next segment
    if (focusedSegment < segments.length - 1) {
      focusedSegment++;
      updateFocusHighlight();
    }
  }

  function adjustSegment(seg, delta) {
    switch (seg) {
      case 'year': date.setFullYear(date.getFullYear() + delta); break;
      case 'month': date.setMonth(date.getMonth() + delta); break;
      case 'day': date.setDate(date.getDate() + delta); break;
      case 'hour': date.setHours(date.getHours() + delta); break;
      case 'minute': date.setMinutes(date.getMinutes() + delta); break;
    }
  }

  function updateDisplay() {
    segEls.year.textContent = String(date.getFullYear());
    segEls.month.textContent = String(date.getMonth() + 1).padStart(2, '0');
    segEls.day.textContent = String(date.getDate()).padStart(2, '0');
    segEls.hour.textContent = String(date.getHours()).padStart(2, '0');
    segEls.minute.textContent = String(date.getMinutes()).padStart(2, '0');
  }

  function updateFocusHighlight() {
    for (let i = 0; i < segments.length; i++) {
      segEls[segments[i]].classList.toggle('tp-focused', i === focusedSegment);
    }
  }

  function emitChange() {
    onChange?.(toISOLocal(date));
  }

  // Public API to set value programmatically
  container.setValue = (val) => {
    date = parseValue(val);
    updateDisplay();
  };

  container.getValue = () => toISOLocal(date);

  return container;
}

function parseValue(str) {
  if (!str) return new Date();
  // Parse YYYY-MM-DDTHH:MM
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

function toISOLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}

function daysInMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}
