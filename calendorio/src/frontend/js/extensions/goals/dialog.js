/**
 * Dialog integration:
 *   - the "Goal" toggle in the event dialog's toggles section
 *   - the "New events default to goal" checkbox in the calendar dialog
 *   - inherit-at-creation for events made outside the dialog
 *   - inside-dialog keyboard handler that maps the goals shortcuts to the
 *     in-dialog "Goal" checkbox (analogous to event_modifiers' pattern)
 */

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
  // Same builder + same action ID hint as the event dialog. Pressing the
  // goals shortcuts inside the calendar dialog flips this checkbox (see the
  // calendarDialog:opened handler below) — mirroring the event-dialog pattern.

  let calDialogIsGoal = false;
  calendar.on('calendarDialog:buildFields', ({ calendar: cal, fields }) => {
    calDialogIsGoal = cal?.default_is_goal === true;
    const row = buildCheckboxWithHint(
      'cal-default-is-goal',
      'New events default to goal',
      calDialogIsGoal,
      toggleIsGoalActionId,
      'When ticked, new events created in this calendar start as goals',
    );
    row.querySelector('input').addEventListener('change', (e) => {
      calDialogIsGoal = e.target.checked;
    });
    fields.push({ id: 'default-is-goal', after: 'duration', element: row });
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

  // --- Dialog-internal keyboards: the goals shortcuts flip the in-dialog
  // checkbox for each dialog. Same pattern as event_modifiers — extracted
  // into a helper because both dialogs use it identically.

  function installDialogKeyHandler(modal, checkboxSelector) {
    const handler = (e) => {
      const combo = eventToCombo(e);
      if (!combo) return;
      const shortcuts = [
        ...calendar.getShortcuts(toggleActionId),
        ...calendar.getShortcuts(toggleIsGoalActionId),
      ];
      if (!shortcuts.includes(combo)) return;
      const cb = modal.querySelector(checkboxSelector);
      if (!cb) return;
      e.preventDefault();
      e.stopPropagation();
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event('change'));
    };
    document.addEventListener('keydown', handler, true);
    return handler;
  }

  const activeHandlers = new Set();
  calendar.on('eventDialog:opened', ({ modal }) => {
    activeHandlers.add(installDialogKeyHandler(modal, '#evt-is-goal'));
  });
  calendar.on('calendarDialog:opened', ({ modal }) => {
    activeHandlers.add(installDialogKeyHandler(modal, '#cal-default-is-goal'));
  });
  calendar.on('popup:closed', () => {
    for (const h of activeHandlers) document.removeEventListener('keydown', h, true);
    activeHandlers.clear();
  });
}
