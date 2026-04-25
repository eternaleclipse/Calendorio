/**
 * detail_tooltip extension
 *
 * When a compact or micro event is keyboard-selected, shows a small
 * tooltip to the right of the block with the event's title and time range.
 * Flips to the left if the tooltip would overflow the viewport.
 *
 * Setting: compact_event_tooltip (boolean, default ON)
 */

export function activate(calendar) {
  calendar.registerSettings('Detail Tooltip', [
    { key: 'enabled', label: 'Show detail tooltip on compact event selection', type: 'checkbox', default: true },
  ]);

  let tooltipEl = null;
  let scrollTarget = null;

  function hide() {
    if (!tooltipEl) return;
    tooltipEl.remove();
    tooltipEl = null;
    if (scrollTarget) {
      scrollTarget.removeEventListener('scroll', hide);
      scrollTarget = null;
    }
  }

  function show(block) {
    hide();

    const text = block.getAttribute('title');
    if (!text) return;

    const [title, time] = text.split('\n');

    tooltipEl = document.createElement('div');
    tooltipEl.className = 'detail-tooltip';

    if (title) {
      const titleEl = document.createElement('div');
      titleEl.className = 'detail-tooltip-title';
      titleEl.textContent = title;
      tooltipEl.appendChild(titleEl);
    }
    if (time) {
      const timeEl = document.createElement('div');
      timeEl.className = 'detail-tooltip-time';
      timeEl.textContent = time;
      tooltipEl.appendChild(timeEl);
    }

    document.body.appendChild(tooltipEl);
    position(block);

    scrollTarget = document.getElementById('calendar-container');
    if (scrollTarget) scrollTarget.addEventListener('scroll', hide);
  }

  function position(block) {
    if (!tooltipEl) return;
    const br = block.getBoundingClientRect();
    const tr = tooltipEl.getBoundingClientRect();
    const gap = 4;

    // Prefer right; flip to left if it would overflow
    let left = br.right + gap;
    if (left + tr.width > window.innerWidth - gap) {
      left = br.left - tr.width - gap;
    }
    left = Math.max(gap, left);

    // Align top with block top; clamp to viewport
    let top = br.top;
    top = Math.min(top, window.innerHeight - tr.height - gap);
    top = Math.max(gap, top);

    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function evaluate() {
    if (!calendar.getExtensionSetting('enabled', true)) { hide(); return; }

    const id = calendar.getState('selectedEventId');
    if (!id) { hide(); return; }

    const recDate = calendar.getState('selectedRecurrenceDate');
    const selector = recDate
      ? `.event-block[data-event-id="${id}"][data-recurrence-date="${recDate}"]`
      : `.event-block[data-event-id="${id}"]`;
    const block = document.querySelector(selector);

    if (block && block.classList.contains('event-time-hidden')) {
      show(block);
    } else {
      hide();
    }
  }

  calendar.on('selection:changed', evaluate);
  calendar.on('view:rendered', evaluate);
}
