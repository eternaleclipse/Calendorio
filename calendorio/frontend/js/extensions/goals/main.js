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
import { eventToCombo } from '../../keyboard.js';

function occurrenceKey(event) {
  if (event._recurrenceDate) return event._recurrenceDate;
  return toDateISO(new Date(event.start));
}

function isComplete(event, key = null) {
  const k = key ?? occurrenceKey(event);
  return Boolean(event.extra_data?.goals?.completions?.[k]);
}

export function activate(calendar) {
  async function setCompletion(event, occKey, targetState) {
    const completions = { ...(event.extra_data?.goals?.completions ?? {}) };
    if (targetState) {
      completions[occKey] = new Date().toISOString();
    } else {
      delete completions[occKey];
    }
    await calendar.updateEventExtData(event.id, 'goals', { completions });
  }

  async function toggleCompletion(event) {
    const key = occurrenceKey(event);
    await setCompletion(event, key, !isComplete(event, key));
  }

  // -- Event block decorator: inject checkbox when event is a goal --

  calendar.addEventBlockDecorator((element, event) => {
    if (!event.extra_data?.goals?.is_goal) return;

    const complete = isComplete(event);
    if (complete) element.classList.add('goal-completed');

    const input = el('input', { type: 'checkbox', class: 'goal-checkbox' });
    input.checked = complete;

    // Custom visual: a styled span with an SVG check inside. The native input
    // stays for state and accessibility but is visually hidden.
    const visual = el('span', { class: 'goal-checkbox-visual' });
    visual.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">
      <path class="goal-checkmark" d="M3 8 L7 12 L13 4"/>
    </svg>`;

    const wrap = el('label', { class: 'goal-checkbox-wrap' }, [input, visual]);

    // Block drag (pointerdown bubbles to calendar container) and
    // dialog-open (click bubbles to the event-block's onClick).
    wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
    wrap.addEventListener('click', (e) => e.stopPropagation());

    input.addEventListener('change', async () => {
      // Trigger animation on tick (not on untick).
      // Commit 6 wires this to the animation_style setting; for now it
      // defaults to 'subtle'.
      if (input.checked) {
        const style = 'subtle';
        if (style !== 'off') {
          const animClass = `goals-anim-${style}`;
          wrap.classList.add(animClass);
          wrap.addEventListener('animationend', () => {
            wrap.classList.remove(animClass);
          }, { once: true });
        }
      }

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

  const toggleActionId = 'goals.toggle-complete-selected';
  calendar.registerAction(toggleActionId, {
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

  const toggleIsGoalActionId = 'goals.toggle-is-goal-selected';
  calendar.registerAction(toggleIsGoalActionId, {
    name: 'Toggle is-goal on selected event',
    category: 'Goals',
    zone: ['mainView'],
    defaults: [],
    handler: async () => {
      await calendar.forEachSelected(async (event) => {
        const current = event.extra_data?.goals?.is_goal === true;
        await calendar.updateEventExtData(event.id, 'goals', { is_goal: !current });
      }, 'Toggle is-goal');
    },
  });

  // -- Event dialog: contribute an "Is goal" checkbox --

  calendar.on('eventDialog:buildFields', ({ event, formData, fields }) => {
    formData.goals_is_goal = event?.extra_data?.goals?.is_goal === true;

    const checkbox = el('input', {
      type: 'checkbox',
      id: 'evt-is-goal',
    });
    checkbox.checked = formData.goals_is_goal;
    checkbox.addEventListener('change', () => { formData.goals_is_goal = checkbox.checked; });

    const group = el('div', { class: 'form-check' }, [
      checkbox,
      el('label', { for: 'evt-is-goal', textContent: 'Is goal' }),
    ]);

    fields.push({ id: 'goals-is-goal', after: 'description', element: group });
  });

  calendar.on('eventDialog:saving', ({ event, changes, formData }) => {
    const existing = changes.extra_data ?? event?.extra_data ?? {};
    changes.extra_data = {
      ...existing,
      goals: {
        ...(existing.goals ?? {}),
        is_goal: formData.goals_is_goal === true,
      },
    };
  });

  // -- Context menu: mark/unmark complete --
  // Only appears for goal events. Label flips based on the right-clicked
  // occurrence's current state. Multi-select wording: "Mark N selected events …".

  calendar.on('contextMenu:opening', ({ context, event, recurrenceDate, items }) => {
    if (context !== 'event') return;
    if (!event?.extra_data?.goals?.is_goal) return;

    const occKey = recurrenceDate ?? toDateISO(new Date(event.start));
    const wasComplete = Boolean(event.extra_data.goals.completions?.[occKey]);

    const multiCount = calendar.getMultiSelectedIds()?.length ?? 0;
    const verb = wasComplete ? 'incomplete' : 'complete';
    const label = multiCount > 1
      ? `Mark ${multiCount} selected events ${verb}`
      : `Mark selected event ${verb}`;

    items.push({
      label,
      action: async () => {
        const targetState = !wasComplete;
        if (multiCount > 1) {
          // Multi-select: each event uses its own start-date key. Recurrence
          // dates only apply to the right-clicked event.
          await calendar.forEachSelected(async (ev) => {
            if (!ev.extra_data?.goals?.is_goal) return;
            const key = toDateISO(new Date(ev.start));
            await setCompletion(ev, key, targetState);
          }, label);
        } else {
          await setCompletion(event, occKey, targetState);
        }
      },
    });
  });

  // -- Dialog-internal handler: toggle the is-goal checkbox --
  // Mirrors event_modifiers pattern. Inside the dialog there's no completion
  // checkbox to flip, so we repurpose the goals keys (Alt+g default + any
  // toggle-is-goal binding the user has added) to flip the is_goal checkbox.

  let dialogKeyHandler = null;
  calendar.on('eventDialog:opened', ({ modal }) => {
    dialogKeyHandler = (e) => {
      const combo = eventToCombo(e);
      if (!combo) return;
      const goalsShortcuts = [
        ...calendar.getShortcuts(toggleActionId),
        ...calendar.getShortcuts(toggleIsGoalActionId),
      ];
      if (!goalsShortcuts.includes(combo)) return;
      const cb = modal.querySelector('#evt-is-goal');
      if (!cb) return;
      e.preventDefault();
      e.stopPropagation();
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event('change'));
    };
    document.addEventListener('keydown', dialogKeyHandler, true);
  });
  calendar.on('popup:closed', () => {
    if (dialogKeyHandler) {
      document.removeEventListener('keydown', dialogKeyHandler, true);
      dialogKeyHandler = null;
    }
  });
}
