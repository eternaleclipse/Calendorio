/**
 * goals extension
 *
 * Lets the user flag any event as a "goal" and tick it complete from a checkbox
 * rendered on the event block.
 *
 * Per-event storage (under event.extra_data.goals):
 *   is_goal:     boolean — when true, the checkbox is rendered on the block.
 *   completions: { [YYYY-MM-DD]: ISO timestamp | null }
 *     Truthy timestamp → that occurrence is complete; absent/null → incomplete.
 *     For recurring events the key is the instance's _recurrenceDate.
 *     For non-recurring events the key is toDateISO(event.start) — same helper
 *     the recurrence engine uses, so the two cases share one shape.
 *
 * Click on the checkbox toggles completion. The handlers stopPropagation on
 * both pointerdown (blocks drag.js, which listens on the container) and click
 * (blocks the event-block's own onClick that opens the dialog).
 */

import { el } from '../../util/dom.js';
import { toDateISO } from '../../util/date.js';

function occurrenceKey(event) {
  if (event._recurrenceDate) return event._recurrenceDate;
  return toDateISO(new Date(event.start));
}

function isComplete(event, key = null) {
  const k = key ?? occurrenceKey(event);
  return Boolean(event.extra_data?.goals?.completions?.[k]);
}

export function activate(calendar) {
  async function toggleCompletion(event) {
    const key = occurrenceKey(event);
    const completions = { ...(event.extra_data?.goals?.completions ?? {}) };
    if (isComplete(event, key)) {
      delete completions[key];
    } else {
      completions[key] = new Date().toISOString();
    }
    await calendar.updateEventExtData(event.id, 'goals', { completions });
  }

  // -- Event block decorator: inject checkbox when event is a goal --

  calendar.addEventBlockDecorator((element, event) => {
    if (!event.extra_data?.goals?.is_goal) return;

    const input = el('input', { type: 'checkbox', class: 'goal-checkbox' });
    input.checked = isComplete(event);

    const wrap = el('label', { class: 'goal-checkbox-wrap' }, [input]);

    // Block drag (pointerdown bubbles to calendar container) and
    // dialog-open (click bubbles to the event-block's onClick).
    wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
    wrap.addEventListener('click', (e) => e.stopPropagation());

    input.addEventListener('change', async () => {
      // Re-read latest stored event in case state has shifted since render.
      // Preserve _recurrenceDate from the rendered instance so the occurrence
      // key is correct for recurring events.
      const events = calendar.getState('events') ?? [];
      const stored = events.find(ev => ev.id === event.id) ?? event;
      const target = event._recurrenceDate
        ? { ...stored, _recurrenceDate: event._recurrenceDate }
        : stored;
      await toggleCompletion(target);
    });

    element.classList.add('has-goal-checkbox');
    element.appendChild(wrap);
  });

  // -- Keyboard action: toggle on selected event(s) --

  calendar.registerAction('goals.toggle-complete-selected', {
    name: 'Toggle complete on selected event',
    category: 'Goals',
    zone: ['mainView'],
    defaults: ['Alt+g'],
    handler: async () => {
      await calendar.forEachSelected(async (event) => {
        if (!event.extra_data?.goals?.is_goal) return;
        await toggleCompletion(event);
      }, 'Toggle goal complete');
    },
  });
}
