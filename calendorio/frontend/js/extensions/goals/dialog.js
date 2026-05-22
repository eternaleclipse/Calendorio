/**
 * Dialog integration:
 *   - the "Goal" toggle in the event dialog's toggles section
 *   - the "New events default to goal" checkbox in the calendar dialog
 *   - inherit-at-creation for events made outside the dialog
 *   - inside-dialog keyboard handler that maps the goals shortcuts to the
 *     in-dialog "Goal" checkbox (analogous to event_modifiers' pattern)
 */

import { el } from '../../util/dom.js';
import { eventToCombo } from '../../keyboard.js';
import { buildCheckboxWithHint } from '../../components/event-dialog-fields.js';
import { calendarDefaultIsGoal } from './helpers.js';

export function registerDialogIntegration(calendar, actionIds) {
  const { toggleActionId, toggleIsGoalActionId } = actionIds;

  // --- Event dialog: contribute the "Goal" toggle into the toggles section ---

  calendar.on('eventDialog:buildToggles', ({ event, formData, isNew, group }) => {
    const eventIsGoal = event?.extra_data?.goals?.is_goal === true;
    formData.goals_is_goal = eventIsGoal || (isNew && calendarDefaultIsGoal(calendar, event?.calendar_id));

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

  // --- Calendar dialog: per-calendar default_is_goal ---

  let calDialogIsGoal = false;
  calendar.on('calendarDialog:buildFields', ({ calendar: cal, fields }) => {
    calDialogIsGoal = cal?.default_is_goal === true;
    const checkbox = el('input', { type: 'checkbox', id: 'cal-default-is-goal' });
    checkbox.checked = calDialogIsGoal;
    checkbox.addEventListener('change', () => { calDialogIsGoal = checkbox.checked; });
    const groupEl = el('div', { class: 'form-check' }, [
      checkbox,
      el('label', { for: 'cal-default-is-goal', textContent: 'New events default to goal' }),
    ]);
    fields.push({ id: 'default-is-goal', after: 'duration', element: groupEl });
  });

  calendar.on('calendarDialog:saving', ({ changes }) => {
    changes.default_is_goal = calDialogIsGoal;
  });

  // --- Inherit on creation outside the dialog (drag-create, paste, API) ---

  calendar.on('event:created', async ({ event }) => {
    if (event.extra_data?.goals?.is_goal !== undefined) return;
    if (!calendarDefaultIsGoal(calendar, event.calendar_id)) return;
    await calendar.updateEventExtData(event.id, 'goals', { is_goal: true });
  });

  // --- Dialog-internal keyboard: Alt+g (and any toggle-is-goal binding) ---
  // flips the in-dialog "Goal" checkbox while the modal is open.

  let dialogKeyHandler = null;
  calendar.on('eventDialog:opened', ({ modal }) => {
    dialogKeyHandler = (e) => {
      const combo = eventToCombo(e);
      if (!combo) return;
      const shortcuts = [
        ...calendar.getShortcuts(toggleActionId),
        ...calendar.getShortcuts(toggleIsGoalActionId),
      ];
      if (!shortcuts.includes(combo)) return;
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
