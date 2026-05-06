/**
 * detail_tooltip extension
 *
 * When a compact or micro event is keyboard-selected, shows a small
 * tooltip to the right of the block with the event's title and time range.
 * Flips to the left if the tooltip would overflow the viewport.
 *
 * Setting: compact_event_tooltip (boolean, default ON)
 */

export const css_files = ['detail_tooltip.css'];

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

  function collectContent(block) {
    const eventId = block.dataset.eventId;
    const siblings = document.querySelectorAll(`.event-block[data-event-id="${eventId}"]`);

    let title = null;
    const times = [];
    for (const sib of siblings) {
      const text = sib.getAttribute('title');
      if (!text) continue;
      const [t, time] = text.split('\n');
      if (!title && t) title = t;
      if (time) times.push(time);
    }
    return { title, times };
  }

  function show(block) {
    hide();

    const { title, times } = collectContent(block);
    if (!title && times.length === 0) return;

    tooltipEl = document.createElement('div');
    tooltipEl.className = 'detail-tooltip';

    if (title) {
      const titleEl = document.createElement('div');
      titleEl.className = 'detail-tooltip-title';
      titleEl.textContent = title;
      tooltipEl.appendChild(titleEl);
    }
    for (const time of times) {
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
    const blocks = document.querySelectorAll(selector);
    const anchor = [...blocks].find(b => b.classList.contains('event-time-hidden'));

    if (anchor) {
      show(anchor);
    } else {
      hide();
    }
  }

  calendar.on('selection:changed', evaluate);
  calendar.on('view:rendered', evaluate);
}
