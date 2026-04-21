import { el } from '../util/dom.js';
import { getSettings } from '../state.js';

/**
 * Generic segmented picker — shared keyboard-navigable input primitive.
 *
 * Used by time-picker, date-picker, and shift-time picker. Handles all shared
 * behavior: left/right focus navigation, up/down adjustment, click-to-focus,
 * digit entry with timeout, wheel support, focus highlighting.
 *
 * Each segment defines its own value model (get/adjust/setDigits). The picker
 * doesn't know what the segments represent — it just navigates between them.
 *
 * @param {Object} opts
 * @param {Array<SegmentDef>} opts.segments - segment definitions (see below)
 * @param {number} [opts.initialFocus=0]    - initially focused segment index
 * @param {string} [opts.className='time-picker'] - container CSS class
 * @param {string} [opts.id]                - element id
 * @param {Function} [opts.onChange]         - called after any value change
 * @returns {HTMLElement} - container with .getValue() attached
 *
 * SegmentDef: {
 *   width:     number,                 // display width for zero-padding (2 or 4)
 *   sep:       string|null,            // separator text BEFORE this segment (null for first)
 *   get:       () => string,           // return current display text
 *   adjust:    (delta: number) => void,// adjust value by delta (up/down arrows)
 *   setDigits: ((num: number) => void)|null, // set from typed digits (null = no digit entry)
 *   onChar:    ((ch: string) => boolean)|null, // handle special chars (e.g. +/-)
 * }
 */
export function createSegmentedPicker({
  segments,
  initialFocus = 0,
  className = 'time-picker',
  id,
  onChange,
}) {
  let focusedIdx = initialFocus;

  const container = el('div', { class: className, id, tabIndex: 0 });
  const segEls = [];

  for (let i = 0; i < segments.length; i++) {
    const def = segments[i];
    if (def.sep) container.appendChild(el('span', { class: 'tp-sep', textContent: def.sep }));
    const segEl = el('span', { class: 'tp-segment' });
    segEl.textContent = def.get();
    segEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      focusedIdx = i;
      container.focus();
      updateFocusHighlight();
    });
    container.appendChild(segEl);
    segEls.push(segEl);
  }

  updateDisplay();
  updateFocusHighlight();

  // ── Keyboard ──

  container.addEventListener('keydown', (e) => {
    const def = segments[focusedIdx];

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusedIdx = Math.max(0, focusedIdx - 1);
      updateFocusHighlight();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusedIdx = Math.min(segments.length - 1, focusedIdx + 1);
      updateFocusHighlight();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      const dir = e.key === 'ArrowUp' ? 1 : -1;
      const step = e.ctrlKey ? (def.ctrlStep ?? 1) : e.shiftKey ? 5 : 1;
      def.adjust(dir * step);
      updateDisplay();
      onChange?.();
      return;
    }
    if (/^\d$/.test(e.key) && def.setDigits) {
      e.preventDefault();
      handleDigitEntry(focusedIdx, parseInt(e.key));
      return;
    }
    if (def.onChar?.(e.key)) {
      e.preventDefault();
      updateDisplay();
      onChange?.();
      return;
    }
  });

  container.addEventListener('focus', () => updateFocusHighlight());
  container.addEventListener('blur', () => {
    segEls.forEach(el => el.classList.remove('tp-focused'));
    digitBuffer = '';
  });

  // ── Wheel ──

  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    const def = segments[focusedIdx];
    def.adjust(e.deltaY < 0 ? 1 : -1);
    updateDisplay();
    onChange?.();
  }, { passive: false });

  // ── Digit entry with buffer ──

  let digitBuffer = '';
  let digitTimeout = null;

  function handleDigitEntry(idx, digit) {
    clearTimeout(digitTimeout);
    digitBuffer += String(digit);
    const def = segments[idx];
    const maxLen = def.width;

    if (digitBuffer.length >= maxLen) {
      applyDigitBuffer(idx);
    } else {
      digitTimeout = setTimeout(() => applyDigitBuffer(idx), getSettings('time_picker_digit_timeout_ms', 800));
      segEls[idx].textContent = digitBuffer.padStart(maxLen, '_');
    }
  }

  function applyDigitBuffer(idx) {
    const num = parseInt(digitBuffer) || 0;
    digitBuffer = '';
    segments[idx].setDigits(num);
    updateDisplay();
    onChange?.();
    // Auto-advance to next segment that accepts digits
    for (let i = idx + 1; i < segments.length; i++) {
      if (segments[i].setDigits) { focusedIdx = i; updateFocusHighlight(); break; }
    }
  }

  // ── Display ──

  function updateDisplay() {
    for (let i = 0; i < segments.length; i++) {
      segEls[i].textContent = segments[i].get();
    }
  }

  function updateFocusHighlight() {
    segEls.forEach((el, i) => el.classList.toggle('tp-focused', i === focusedIdx));
  }

  return container;
}
