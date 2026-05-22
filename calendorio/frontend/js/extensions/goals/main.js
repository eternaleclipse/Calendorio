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
import { promptConfirm } from '../../util/copy-helpers.js';
import { buildCheckboxWithHint } from '../../components/event-dialog-fields.js';

function occurrenceKey(event) {
  if (event._recurrenceDate) return event._recurrenceDate;
  return toDateISO(new Date(event.start));
}

function isComplete(event, key = null) {
  const k = key ?? occurrenceKey(event);
  return Boolean(event.extra_data?.goals?.completions?.[k]);
}

export function activate(calendar) {
  // Pending tick animations: keyed by `${eventId}|${occKey}`. Every toggle-to-
  // complete (checkbox, Alt+g, context menu) adds to this set. The decorator
  // consumes the entry on the next render so the new DOM element gets the
  // animation. One code path covers every entry point.
  const pendingAnimations = new Set();
  const animKey = (id, occKey) => `${id}|${occKey}`;

  /**
   * Write the completion entry for one occurrence.
   * Returns true if the change was applied, false if the user cancelled
   * via the confirm_uncomplete prompt.
   */
  async function setCompletion(event, occKey, targetState) {
    if (!targetState && calendar.getExtensionSetting('confirm_uncomplete', false)) {
      const title = event.title || 'this event';
      const ok = await promptConfirm('Unmark goal?', {
        message: `Mark "${title}" as incomplete?`,
        okLabel: 'Mark incomplete',
      });
      if (!ok) return false;
    }
    const completions = { ...(event.extra_data?.goals?.completions ?? {}) };
    if (targetState) {
      completions[occKey] = new Date().toISOString();
      if (calendar.getExtensionSetting('animation_style', 'subtle') !== 'off') {
        pendingAnimations.add(animKey(event.id, occKey));
      }
    } else {
      delete completions[occKey];
    }
    await calendar.updateEventExtData(event.id, 'goals', { completions });
    return true;
  }

  async function toggleCompletion(event) {
    const key = occurrenceKey(event);
    return setCompletion(event, key, !isComplete(event, key));
  }

  // -- Settings ─────────────────────────────────────────────────────────────

  calendar.registerSettings('Goals', [
    {
      key: 'animation_style', label: 'Tick animation', type: 'select', default: 'subtle',
      options: [
        { value: 'off',         label: 'Off (instant)' },
        { value: 'subtle',      label: 'Subtle (bounce + draw)' },
        { value: 'celebratory', label: 'Celebratory (bounce + confetti)' },
      ],
    },
    { key: 'strike_through_title',    label: 'Strike-through completed event titles', type: 'checkbox', default: true },
    { key: 'copy_completion_on_paste', label: 'Preserve completion when copy-pasting events', type: 'checkbox', default: false },
    { key: 'show_checkbox_on_storage', label: 'Show goal checkbox on storage-area events', type: 'checkbox', default: true },
    { key: 'hide_checkbox_on_micro',   label: 'Hide goal checkbox on very small events', type: 'checkbox', default: true },
    { key: 'confirm_uncomplete',       label: 'Confirm before unticking a completed goal', type: 'checkbox', default: false },
  ]);

  // Sync settings → body classes (CSS handles the rest).
  function syncBodyClasses() {
    document.body.classList.toggle('goals-no-strike',
      !calendar.getExtensionSetting('strike_through_title', true));
    document.body.classList.toggle('goals-show-on-micro',
      !calendar.getExtensionSetting('hide_checkbox_on_micro', true));
  }
  syncBodyClasses();
  calendar.subscribe('settings', syncBodyClasses);

  // -- Event block decorator: inject checkbox when event is a goal --

  calendar.addEventBlockDecorator((element, event) => {
    if (!event.extra_data?.goals?.is_goal) return;
    if (event.extra_data?.storage === true &&
        !calendar.getExtensionSetting('show_checkbox_on_storage', true)) return;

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
      const willComplete = input.checked;
      // Re-read latest stored event in case state has shifted since render.
      // Preserve _recurrenceDate from the rendered instance so the occurrence
      // key is correct for recurring events.
      const events = calendar.getState('events') ?? [];
      const stored = events.find(ev => ev.id === event.id) ?? event;
      const target = event._recurrenceDate
        ? { ...stored, _recurrenceDate: event._recurrenceDate }
        : stored;
      const key = occurrenceKey(target);
      const applied = await setCompletion(target, key, willComplete);
      if (!applied) {
        // User cancelled the confirm-uncomplete prompt; revert the visual.
        input.checked = !willComplete;
      }
    });

    // Consume any pending animation queued by setCompletion. Re-render runs
    // synchronously after the event:updated state set, so this fires for the
    // toggle path that just completed — whether it came from the checkbox,
    // Alt+g, or the context menu.
    const renderKey = animKey(event.id, occurrenceKey(event));
    if (complete && pendingAnimations.has(renderKey)) {
      pendingAnimations.delete(renderKey);
      const style = calendar.getExtensionSetting('animation_style', 'subtle');
      if (style !== 'off') {
        const animClass = `goals-anim-${style}`;
        requestAnimationFrame(() => {
          wrap.classList.add(animClass);
          wrap.addEventListener('animationend', () => {
            wrap.classList.remove(animClass);
          }, { once: true });
        });
      }
    }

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

  function calendarDefaultIsGoal(calendarId) {
    if (!calendarId) return false;
    const cal = (calendar.getState('calendars') ?? []).find(c => c.id === calendarId);
    return cal?.default_is_goal === true;
  }

  calendar.on('eventDialog:buildToggles', ({ event, formData, isNew, group }) => {
    const eventIsGoal = event?.extra_data?.goals?.is_goal === true;
    formData.goals_is_goal = eventIsGoal || (isNew && calendarDefaultIsGoal(event?.calendar_id));

    const row = buildCheckboxWithHint(
      'evt-is-goal',
      'Goal',
      formData.goals_is_goal,
      toggleIsGoalActionId,
      'Adds a tick-checkbox to this event — for crossing it off when done',
    );
    row.querySelector('input').addEventListener('change', (e) => {
      formData.goals_is_goal = e.target.checked;
    });
    group.appendChild(row);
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

  // -- Calendar dialog: per-calendar default_is_goal flag --
  // Events created in a calendar with default_is_goal=true inherit is_goal=true
  // at creation time. Existing events are NOT updated when the flag flips.

  let calDialogIsGoal = false;
  calendar.on('calendarDialog:buildFields', ({ calendar: cal, fields }) => {
    calDialogIsGoal = cal?.default_is_goal === true;

    const checkbox = el('input', { type: 'checkbox', id: 'cal-default-is-goal' });
    checkbox.checked = calDialogIsGoal;
    checkbox.addEventListener('change', () => { calDialogIsGoal = checkbox.checked; });

    const group = el('div', { class: 'form-check' }, [
      checkbox,
      el('label', { for: 'cal-default-is-goal', textContent: 'New events default to goal' }),
    ]);
    fields.push({ id: 'default-is-goal', after: 'duration', element: group });
  });

  calendar.on('calendarDialog:saving', ({ changes }) => {
    changes.default_is_goal = calDialogIsGoal;
  });

  // Patch newly-created events outside the dialog (drag-create, paste, API)
  // whose calendar inherits but whose extra_data doesn't yet carry is_goal.
  calendar.on('event:created', async ({ event }) => {
    if (event.extra_data?.goals?.is_goal !== undefined) return;
    if (!calendarDefaultIsGoal(event.calendar_id)) return;
    await calendar.updateEventExtData(event.id, 'goals', { is_goal: true });
  });

  // -- Copy/paste: strip completions on copy when setting is OFF --
  // Listens to the generic event:beforeCopy hook emitted by util/copy-helpers.js
  // (stripMeta). Mutating copyData.extra_data.goals.completions affects all
  // copy paths: clipboard, templates, copy-to-day, copy-to-storage, etc.

  calendar.on('event:beforeCopy', ({ copyData }) => {
    if (calendar.getExtensionSetting('copy_completion_on_paste', false)) return;
    if (!copyData.extra_data?.goals?.completions) return;
    copyData.extra_data = {
      ...copyData.extra_data,
      goals: { ...copyData.extra_data.goals, completions: {} },
    };
  });

  // -- Search scopes --
  // Narrow results to is_goal / completed / uncompleted events.
  // Each scope is OFF by default; ON acts as a positive filter.

  // "Filter when ON" semantics — each scope is OFF by default; turning it ON
  // restricts results to events matching the predicate.

  calendar.emit('search:registerScope', {
    key: 'is_goal',
    label: '[G]oal',
    hoverText: 'Show only events marked as goals',
    defaultOn: false,
    shortcuts: [],
    filter: (event, active) =>
      !active || event.extra_data?.goals?.is_goal === true,
  });

  calendar.emit('search:registerScope', {
    key: 'completed',
    label: 'Compl[e]ted',
    hoverText: 'Show only completed goal occurrences',
    defaultOn: false,
    shortcuts: [],
    filter: (event, active) => {
      if (!active) return true;
      const goals = event.extra_data?.goals;
      if (!goals?.is_goal) return false;
      const key = event._recurrenceDate ?? toDateISO(new Date(event.start));
      return Boolean(goals.completions?.[key]);
    },
  });

  calendar.emit('search:registerScope', {
    key: 'uncompleted',
    label: 'U[n]completed',
    hoverText: 'Show only incomplete goal occurrences',
    defaultOn: false,
    shortcuts: [],
    filter: (event, active) => {
      if (!active) return true;
      const goals = event.extra_data?.goals;
      if (!goals?.is_goal) return false;
      const key = event._recurrenceDate ?? toDateISO(new Date(event.start));
      return !goals.completions?.[key];
    },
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
        const rightClickedId = event.id;
        // For the right-clicked event we use its (possibly recurrence-aware)
        // occurrence key; other multi-selected events use their own start date.
        await calendar.forEachSelected(async (ev) => {
          if (!ev.extra_data?.goals?.is_goal) return;
          const key = (ev.id === rightClickedId)
            ? occKey
            : toDateISO(new Date(ev.start));
          await setCompletion(ev, key, targetState);
        }, label);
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
