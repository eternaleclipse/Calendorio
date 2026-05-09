/**
 * reminders extension
 *
 * Adds reminder/notification support to events.
 * Reminders can be minutes_before, hours_before, days_before, weeks_before, or at_time_of_event.
 * Displays in event dialog and fires OS notifications via the notify abstraction.
 */

import { el } from '../../util/dom.js';
import { notify } from '../../util/notify.js';
import { expandRecurrence } from '../../util/recurrence.js';

// -- Helpers --

function toMinutesBefore(reminder) {
  if (!reminder || reminder.type === 'at_time_of_event') return 0;
  const mul = {
    minutes_before: 1,
    hours_before: 60,
    days_before: 1440,
    weeks_before: 10080,
  };
  return (reminder.value ?? 0) * (mul[reminder.type] || 1);
}

function formatReminderLabel(reminder) {
  if (!reminder) return 'At time of event';
  switch (reminder.type) {
    case 'at_time_of_event': return 'At time of event';
    case 'minutes_before': return `${reminder.value} minute${reminder.value === 1 ? '' : 's'} before`;
    case 'hours_before': return `${reminder.value} hour${reminder.value === 1 ? '' : 's'} before`;
    case 'days_before': return `${reminder.value} day${reminder.value === 1 ? '' : 's'} before`;
    case 'weeks_before': return `${reminder.value} week${reminder.value === 1 ? '' : 's'} before`;
    default: return '(unknown)';
  }
}

function hashId(str) {
  let h = 0;
  for (const c of str) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 0x7FFFFFFF || 1;
}

// -- Dialog UI --

function buildReminderUI(formData, isNew = false) {
  const container = el('div', { class: 'form-group', style: { borderTop: '1px solid var(--color-border)', paddingTop: '12px', marginTop: '8px' } });
  container.appendChild(el('label', { textContent: 'Reminders', style: { marginBottom: '8px', display: 'block' } }));

  // Inherit checkbox
  const inheritRow = el('div', { class: 'form-check' }, [
    el('input', { type: 'checkbox', id: 'evt-reminders-inherit' }),
    el('label', { for: 'evt-reminders-inherit', textContent: 'Inherit from calendar' }),
  ]);
  const inheritCheckbox = inheritRow.querySelector('input');
  inheritCheckbox.checked = formData.reminders === null;
  container.appendChild(inheritRow);

  // Reminders list (hidden when inherit is checked)
  const listContainer = el('div', { id: 'evt-reminders-list', style: { marginTop: '8px', display: inheritCheckbox.checked ? 'none' : 'block' } });
  container.appendChild(listContainer);

  // Rebuild list function
  function rebuildList() {
    listContainer.innerHTML = '';
    const reminders = formData.reminders || [];
    for (let i = 0; i < reminders.length; i++) {
      const reminder = reminders[i];
      const row = el('div', { style: { display: 'flex', gap: '4px', marginBottom: '4px', alignItems: 'center' } }, [
        el('span', { style: { minWidth: '120px' }, textContent: formatReminderLabel(reminder) }),
        el('button', {
          type: 'button',
          class: 'btn btn-sm',
          textContent: '\u2715',
          style: { padding: '2px 6px', fontSize: 'var(--font-size-sm)' },
          onClick: () => {
            reminders.splice(i, 1);
            rebuildList();
          },
        }),
      ]);
      listContainer.appendChild(row);
    }

    // Add reminder button
    const addBtn = el('button', {
      type: 'button',
      class: 'btn btn-sm',
      textContent: '+ Add reminder',
      style: { marginTop: '4px' },
      onClick: () => {
        const reminders = formData.reminders || [];
        reminders.push({ type: 'minutes_before', value: 15 });
        showReminderPicker(reminders, reminders.length - 1, rebuildList);
      },
    });
    listContainer.appendChild(addBtn);
  }

  // Inherit toggle
  inheritCheckbox.addEventListener('change', () => {
    if (isNew) formData._touched?.add('reminders');
    if (inheritCheckbox.checked) {
      formData.reminders = null;
      listContainer.style.display = 'none';
    } else {
      formData.reminders = [];
      listContainer.style.display = 'block';
      rebuildList();
    }
  });

  if (formData.reminders !== null) {
    rebuildList();
  }

  return container;
}

function showReminderPicker(reminders, index, onDone) {
  const reminder = reminders[index] || { type: 'minutes_before', value: 15 };
  const modal = el('div', {
    class: 'modal',
    style: {
      position: 'fixed',
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      zIndex: 10000,
      backgroundColor: 'var(--color-bg)',
      padding: '16px',
      borderRadius: '4px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
      minWidth: '300px',
    },
  });

  const typeSelect = el('select', { id: 'reminder-type', style: { width: '100%', marginBottom: '8px' } }, [
    el('option', { value: 'at_time_of_event', textContent: 'At time of event' }),
    el('option', { value: 'minutes_before', textContent: 'Minutes before' }),
    el('option', { value: 'hours_before', textContent: 'Hours before' }),
    el('option', { value: 'days_before', textContent: 'Days before' }),
    el('option', { value: 'weeks_before', textContent: 'Weeks before' }),
  ]);
  typeSelect.value = reminder.type;

  const valueInput = el('input', {
    type: 'number',
    id: 'reminder-value',
    min: '-250000',
    max: '250000',
    value: reminder.value || 0,
    style: { width: '100%', marginBottom: '8px', display: reminder.type === 'at_time_of_event' ? 'none' : 'block' },
  });

  typeSelect.addEventListener('change', () => {
    valueInput.style.display = typeSelect.value === 'at_time_of_event' ? 'none' : 'block';
  });

  modal.appendChild(el('div', { style: { marginBottom: '4px' } }, [el('label', { textContent: 'Type', style: { display: 'block', marginBottom: '4px' } })]));
  modal.appendChild(typeSelect);
  modal.appendChild(el('div', { style: { marginBottom: '4px' } }, [el('label', { textContent: 'Value', style: { display: 'block', marginBottom: '4px' } })]));
  modal.appendChild(valueInput);

  modal.appendChild(el('div', { style: { display: 'flex', gap: '4px', marginTop: '12px' } }, [
    el('button', { class: 'btn btn-primary', textContent: 'OK', onClick: () => {
      reminder.type = typeSelect.value;
      if (reminder.type !== 'at_time_of_event') {
        reminder.value = parseInt(valueInput.value) || 0;
      }
      document.body.removeChild(modal);
      document.body.removeChild(overlay);
      onDone();
    } }),
    el('button', { class: 'btn', textContent: 'Cancel', onClick: () => {
      document.body.removeChild(modal);
      document.body.removeChild(overlay);
    } }),
  ]));

  const overlay = el('div', {
    style: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.3)',
      zIndex: 9999,
    },
    onClick: () => {
      document.body.removeChild(modal);
      document.body.removeChild(overlay);
    },
  });

  document.body.appendChild(overlay);
  document.body.appendChild(modal);
  valueInput.focus();
}

// -- Scheduler --

const firedNotifications = new Set(); // "${eventId}:${occDate}:${minutesBefore}"

function checkReminders(calendar) {
  const now = new Date();
  const events = calendar.getState('events') || [];
  const calendars = calendar.getState('calendars') || [];

  for (const event of events) {
    // Resolve effective reminders
    const reminders = resolveEventReminders(event, calendars);
    if (!reminders || reminders.length === 0) continue;

    // Get instances to check (recurring or just this event)
    let instances = [];
    if (event.recurrence) {
      // Expand for a wide window: now - 5 min to now + max reminder time + 5 min
      const maxMinutes = Math.max(...reminders.map(toMinutesBefore), 0);
      const rangeStart = new Date(now.getTime() - 5 * 60_000);
      const rangeEnd = new Date(now.getTime() + (maxMinutes + 5) * 60_000);
      instances = expandRecurrence(event, rangeStart, rangeEnd, {
        maxInstances: calendar.getSettings('recurrence_max_instances'),
        weekStartDay: calendar.getSettings('week_start_day'),
      });
    } else {
      instances = [event];
    }

    for (const instance of instances) {
      for (const reminder of reminders) {
        const minutesBefore = toMinutesBefore(reminder);
        const fireAtMs = new Date(instance.start).getTime() - minutesBefore * 60_000;
        const timeSinceFire = now.getTime() - fireAtMs;

        // Fire if within 30s window and not yet fired
        if (timeSinceFire >= 0 && timeSinceFire < 30_000) {
          const occDate = instance._recurrenceDate || new Date(instance.start).toISOString().split('T')[0];
          const key = `${event.id}:${occDate}:${minutesBefore}`;

          if (!firedNotifications.has(key)) {
            // Calculate expiry: time until event start (or end, based on setting)
            const eventStart = new Date(instance.start);
            const eventEnd = new Date(instance.end || instance.start);
            const expireMs = Math.max(0, eventEnd.getTime() - now.getTime());

            const replaceId = hashId(`${event.id}:${occDate}`);
            const label = formatReminderLabel(reminder);
            notify(instance.title || '(no title)', label, { replaceId, expireMs });

            firedNotifications.add(key);
          }
        }
      }
    }
  }
}

function resolveEventReminders(event, calendars) {
  if (event.reminders !== null) return event.reminders;
  if (!event.calendar_id) return [];
  const cal = calendars.find(c => c.id === event.calendar_id);
  if (!cal) return [];
  if (cal.default_reminders !== null) return cal.default_reminders;
  return [];
}

// -- Extension activation --

export function activate(calendar) {
  // Contribute reminders field to the event dialog
  calendar.on('eventDialog:buildFields', ({ event, formData, isNew, fields }) => {
    // For existing events, use the event's reminders.
    // For new events, formData.reminders is already set to null (inherit) by buildFormData.
    if (event) formData.reminders = event.reminders ?? null;

    const reminderUI = buildReminderUI(formData, isNew);
    fields.push({ id: 'reminders', after: 'calendar', element: reminderUI });
  });

  // When the calendar changes and reminders aren't touched, reset the UI to "inherit"
  calendar.on('eventDialog:calendarChanged', ({ modal, formData }) => {
    // formData.reminders is already reset to null by the dialog's calendar-change handler.
    // Just update the UI: check the inherit checkbox and hide the list.
    const inheritCb = modal?.querySelector('#evt-reminders-inherit');
    const listContainer = modal?.querySelector('#evt-reminders-list');
    if (inheritCb) inheritCb.checked = true;
    if (listContainer) listContainer.style.display = 'none';
  });

  // Save reminders
  calendar.on('eventDialog:saving', ({ event, changes, modal, formData, isNew }) => {
    changes.reminders = formData.reminders;
  });

  // -- Calendar dialog: default reminders --

  let calDialogReminders = [];

  calendar.on('calendarDialog:buildFields', ({ calendar: cal, fields }) => {
    calDialogReminders = Array.isArray(cal.default_reminders) ? [...cal.default_reminders] : [];

    const container = el('div', { class: 'form-group', style: { borderTop: '1px solid var(--color-border)', paddingTop: '12px', marginTop: '8px' } });
    container.appendChild(el('label', { textContent: 'Default reminders', style: { marginBottom: '8px', display: 'block' } }));

    const listContainer = el('div', { id: 'cal-reminders-list', style: { marginTop: '8px' } });
    container.appendChild(listContainer);

    function rebuildList() {
      listContainer.innerHTML = '';
      for (let i = 0; i < calDialogReminders.length; i++) {
        const reminder = calDialogReminders[i];
        const row = el('div', { style: { display: 'flex', gap: '4px', marginBottom: '4px', alignItems: 'center' } }, [
          el('span', { style: { minWidth: '120px' }, textContent: formatReminderLabel(reminder) }),
          el('button', {
            type: 'button',
            class: 'btn btn-sm',
            textContent: '\u2715',
            style: { padding: '2px 6px', fontSize: 'var(--font-size-sm)' },
            onClick: () => {
              calDialogReminders.splice(i, 1);
              rebuildList();
            },
          }),
        ]);
        listContainer.appendChild(row);
      }

      listContainer.appendChild(el('button', {
        type: 'button',
        class: 'btn btn-sm',
        textContent: '+ Add reminder',
        style: { marginTop: '4px' },
        onClick: () => {
          calDialogReminders.push({ type: 'minutes_before', value: 15 });
          showReminderPicker(calDialogReminders, calDialogReminders.length - 1, rebuildList);
        },
      }));
    }

    rebuildList();
    fields.push({ id: 'default-reminders', after: 'duration', element: container });
  });

  calendar.on('calendarDialog:saving', ({ calendar: cal, changes }) => {
    changes.default_reminders = calDialogReminders.length > 0 ? calDialogReminders : null;
  });

  // Start scheduler
  setInterval(() => {
    try {
      checkReminders(calendar);
    } catch (err) {
      console.error('[reminders] Scheduler error:', err);
    }
  }, 30_000);

  // Also run immediately on activation
  checkReminders(calendar);
}
