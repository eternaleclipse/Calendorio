/**
 * event_ops extension
 *
 * Keyboard shortcuts for event CRUD operations:
 * create, edit, delete, duplicate, copy-to-date, group, ungroup.
 */

import { el } from '../util/dom.js';
import { getDateFormat, formatDateByFormat, parseDateByFormat } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { openModal } from '../components/modal.js';

function copyEventToDate(calendar, event) {
  const resolved = resolveTime(event);
  const dateFmt = getDateFormat();

  const { modal, body, close } = openModal({ title: 'Copy to Another Date' });

  const dateInput = el('input', {
    type: 'text',
    id: 'copy-to-date-input',
    value: formatDateByFormat(resolved.start, dateFmt),
    placeholder: dateFmt,
    autocomplete: 'off',
    style: { width: '100%' },
  });
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: `Target date (${dateFmt})` }),
    dateInput,
  ]));

  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Copy', onClick: handleCopy }),
  ]));

  requestAnimationFrame(() => { dateInput.focus(); dateInput.select(); });

  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    modal.querySelector('.btn-primary')?.click();
  });

  dateInput.addEventListener('input', () => {
    dateInput.style.borderColor = '';
  });

  function handleCopy() {
    const parsed = parseDateByFormat(dateInput.value.trim(), dateFmt);
    if (!parsed) {
      dateInput.style.borderColor = 'var(--color-danger)';
      return;
    }

    const originalMidnight = new Date(resolved.start);
    originalMidnight.setHours(0, 0, 0, 0);
    const targetMidnight = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    const dayOffsetMs = targetMidnight - originalMidnight;

    const newStart = new Date(resolved.start.getTime() + dayOffsetMs);
    const newEnd = new Date(resolved.end.getTime() + dayOffsetMs);

    const suffix = calendar.getSettings('duplicate_suffix_copy', true) !== false ? ` ${calendar.getSettings('duplicate_suffix_text', '(copy)')}` : '';
    const { id, created_at, updated_at, deleted_at, group_event_id, ...rest } = event;
    const defaults = {
      ...rest,
      title: (event.title || '') + suffix,
      start: newStart,
      end: newEnd,
      recurrence: null,
    };

    close();
    calendar.showEventDialog(null, defaults, () => calendar.reloadData());
  }
}

export function activate(calendar) {
  calendar.registerAction('event.create', {
    name: 'Create event', category: 'Event Actions',
    defaults: ['c', 'n'],
    handler: () => {
      const start = new Date();
      const snap = calendar.getSettings('event_creation_snap_minutes', 15);
      start.setMinutes(Math.round(start.getMinutes() / snap) * snap, 0, 0);
      calendar.showEventDialog(null, { start }, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.edit', {
    name: 'Edit selected event', category: 'Event Actions',
    defaults: ['Enter', 'e'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (event) calendar.showEventDialog(event, {}, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.delete', {
    name: 'Delete selected event', category: 'Event Actions',
    defaults: ['Delete', 'Backspace'],
    handler: async () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      if (calendar.getSettings('confirm_delete', false)) {
        if (!confirm(`Delete "${event.title || '(no title)'}"?`)) return;
      }
      const sorted = calendar.getVisibleEventsSorted();
      const idx = sorted.findIndex(e => e.id === event.id);
      const nextEvent = sorted[idx + 1] || sorted[idx - 1] || null;
      try {
        await calendar.deleteEvent(event.id);
        await calendar.reloadData();
        calendar.selectEvent(nextEvent ? nextEvent.id : null, { recurrenceDate: nextEvent?._recurrenceDate || null });
      } catch (err) {
        console.error('Delete failed:', err);
      }
    },
  });

  calendar.registerAction('event.duplicate', {
    name: 'Duplicate selected event', category: 'Event Actions',
    defaults: ['Ctrl+d'],
    handler: async () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      const suffix = calendar.getSettings('duplicate_suffix_copy', true) !== false ? ` ${calendar.getSettings('duplicate_suffix_text', '(copy)')}` : '';
      const { id, created_at, updated_at, deleted_at, ...rest } = event;
      try {
        const dup = await calendar.addEvent({ ...rest, title: event.title + suffix });
        await calendar.reloadData();
        calendar.selectEvent(dup.id);
      } catch (err) {
        console.error('Duplicate failed:', err);
      }
    },
  });

  calendar.registerAction('event.copy-to-date', {
    name: 'Copy event to another date', category: 'Event Actions',
    description: 'Copy the selected event to a different date and open the edit dialog',
    defaults: ['Ctrl+Shift+d'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      copyEventToDate(calendar, event);
    },
  });

  calendar.registerAction('event.create-on-day', {
    name: 'Create event on current day', category: 'Event Actions',
    description: 'Open create dialog on the current navigated day',
    defaults: ['Space'],
    handler: () => {
      const day = calendar.getState('currentDate');
      const now = new Date();
      const start = new Date(day);
      const snap = calendar.getSettings('event_creation_snap_minutes', 15);
      start.setHours(now.getHours(), Math.round(now.getMinutes() / snap) * snap, 0, 0);
      calendar.showEventDialog(null, { start }, () => calendar.reloadData());
    },
  });

  calendar.registerAction('event.group', {
    name: 'Group selected events', category: 'Event Actions',
    defaults: ['Ctrl+g'],
    handler: async () => {
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length < 2) return;
      const groupEventId = crypto.randomUUID();
      try {
        for (const id of ids) {
          await calendar.updateEvent(id, { group_event_id: groupEventId });
        }
        await calendar.reloadData();
      } catch (err) { console.error('Group failed:', err); }
    },
  });

  calendar.registerAction('event.ungroup', {
    name: 'Ungroup selected events', category: 'Event Actions',
    defaults: ['Ctrl+Shift+g'],
    handler: async () => {
      const events = calendar.getState('events');
      const multiSelectedIds = calendar.getMultiSelectedIds();
      const selectedEvents = events.filter(e => multiSelectedIds.has(e.id));
      const groupIds = new Set(selectedEvents.map(e => e.group_event_id).filter(Boolean));
      if (groupIds.size === 0) return;
      try {
        for (const event of events) {
          if (event.group_event_id && groupIds.has(event.group_event_id)) {
            await calendar.updateEvent(event.id, { group_event_id: null });
          }
        }
        await calendar.reloadData();
      } catch (err) { console.error('Ungroup failed:', err); }
    },
  });
}
