/**
 * Event CRUD and navigation action handlers.
 */

import { el } from '../util/dom.js';
import { toDateISO } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { get, set } from '../state.js';
import { deleteEvent, updateEvent, addEvent } from '../storage.js';
import { showEventDialog } from '../components/event-dialog.js';
import { openModal } from '../components/modal.js';
import { selectEvent, selectNextEvent, selectPrevEvent, getSelectedEvent, getVisibleEventsSorted, getMultiSelectedIds } from '../core/selection.js';
import { bus } from '../util/event-bus.js';
import { eventToCombo } from '../keyboard.js';

/**
 * Open a "pick a date" dialog and copy the given event to that date.
 * The event edit dialog opens pre-filled so the user can review before saving.
 *
 * @param {Object} event - the source event
 * @param {Function} reloadFn - called after the copy is saved
 */
export function copyEventToDate(event, reloadFn) {
  const resolved = resolveTime(event);
  const defaultDate = toDateISO(resolved.start);

  const { modal, body, close } = openModal({ title: 'Copy to Another Date' });

  const dateInput = el('input', {
    type: 'date',
    id: 'copy-to-date-input',
    value: defaultDate,
    style: { width: '100%' },
  });
  body.appendChild(el('div', { class: 'form-group' }, [
    el('label', { textContent: 'Target date' }),
    dateInput,
  ]));

  modal.appendChild(el('div', { class: 'modal-actions' }, [
    el('button', { class: 'btn', textContent: 'Cancel', onClick: close }),
    el('button', { class: 'btn btn-primary', textContent: 'Copy', onClick: handleCopy }),
  ]));

  requestAnimationFrame(() => dateInput.focus());

  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    modal.querySelector('.btn-primary')?.click();
  });

  function handleCopy() {
    const dateVal = dateInput.value;
    if (!dateVal) return;

    const [year, month, day] = dateVal.split('-').map(Number);
    const originalMidnight = new Date(resolved.start);
    originalMidnight.setHours(0, 0, 0, 0);
    const targetMidnight = new Date(year, month - 1, day);
    const dayOffsetMs = targetMidnight - originalMidnight;

    const newStart = new Date(resolved.start.getTime() + dayOffsetMs);
    const newEnd = new Date(resolved.end.getTime() + dayOffsetMs);

    const s = get('settings'); const suffix = s?.duplicate_suffix_copy !== false ? ` ${s?.duplicate_suffix_text ?? '(copy)'}` : '';
    const { id, created_at, updated_at, deleted_at, group_event_id, ...rest } = event;
    const defaults = {
      ...rest,
      title: (event.title || '') + suffix,
      start: newStart,
      end: newEnd,
      recurrence: null,
    };

    close();
    showEventDialog(null, defaults, reloadFn);
  }
}

export function register(keyboard, { reloadAndRefresh, renderView }) {
  // View switching
  keyboard.registerAction('view.day', {
    name: 'Day view', category: 'Views',
    defaults: ['d'],
    handler: () => { set('currentView', 'day'); renderView(); },
  });
  keyboard.registerAction('view.nday', {
    name: 'N-day view', category: 'Views',
    defaults: ['3'],
    handler: () => { set('currentView', 'nday'); renderView(); },
  });
  keyboard.registerAction('view.week', {
    name: 'Week view', category: 'Views',
    defaults: ['w'],
    handler: () => { set('currentView', 'week'); renderView(); },
  });
  keyboard.registerAction('view.month', {
    name: 'Month view', category: 'Views',
    defaults: ['m'],
    handler: () => { set('currentView', 'month'); renderView(); },
  });

  // Event navigation
  keyboard.registerAction('event.next', {
    name: 'Select next event', category: 'Event Navigation',
    defaults: ['ArrowDown', 'j'],
    handler: selectNextEvent,
  });
  keyboard.registerAction('event.prev', {
    name: 'Select previous event', category: 'Event Navigation',
    defaults: ['ArrowUp', 'k'],
    handler: selectPrevEvent,
  });
  keyboard.registerAction('event.deselect', {
    name: 'Deselect event', category: 'Event Navigation',
    defaults: ['Escape'],
    handler: () => selectEvent(null),
  });

  keyboard.registerAction('event.next-in-day', {
    name: 'Next event (same day)', category: 'Event Navigation',
    defaults: ['Tab'],
    handler: () => {
      const currentId = get('selectedEventId');
      const sorted = getVisibleEventsSorted();
      if (sorted.length === 0) return;
      if (!currentId) { selectEvent(sorted[0].id); return; }

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { selectNextEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) { selectNextEvent(); return; }

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const nextIdx = (idx + 1) % sameDayEvents.length;
      selectEvent(sameDayEvents[nextIdx].id);
    },
  });
  keyboard.registerAction('event.prev-in-day', {
    name: 'Previous event (same day)', category: 'Event Navigation',
    defaults: ['Shift+Tab'],
    handler: () => {
      const currentId = get('selectedEventId');
      const sorted = getVisibleEventsSorted();
      if (sorted.length === 0) return;
      if (!currentId) { selectEvent(sorted[sorted.length - 1].id); return; }

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { selectPrevEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) { selectPrevEvent(); return; }

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const prevIdx = (idx - 1 + sameDayEvents.length) % sameDayEvents.length;
      selectEvent(sameDayEvents[prevIdx].id);
    },
  });

  // Event CRUD
  keyboard.registerAction('event.create', {
    name: 'Create event', category: 'Event Actions',
    defaults: ['c', 'n'],
    handler: () => {
      const start = new Date();
      const snap = get('settings')?.event_creation_snap_minutes ?? 15;
      start.setMinutes(Math.round(start.getMinutes() / snap) * snap, 0, 0);
      showEventDialog(null, { start }, () => reloadAndRefresh());
    },
  });
  keyboard.registerAction('event.edit', {
    name: 'Edit selected event', category: 'Event Actions',
    defaults: ['Enter', 'e'],
    handler: () => {
      const event = getSelectedEvent();
      if (event) showEventDialog(event, {}, () => reloadAndRefresh());
    },
  });
  keyboard.registerAction('event.delete', {
    name: 'Delete selected event', category: 'Event Actions',
    defaults: ['Delete', 'Backspace'],
    handler: async () => {
      const event = getSelectedEvent();
      if (!event) return;
      const settings = get('settings');
      if (settings?.confirm_delete) {
        if (!confirm(`Delete "${event.title || '(no title)'}"?`)) return;
      }
      // Find next/prev event to select after deletion
      const sorted = getVisibleEventsSorted();
      const idx = sorted.findIndex(e => e.id === event.id);
      const nextEvent = sorted[idx + 1] || sorted[idx - 1] || null;
      try {
        await deleteEvent(event.id);
        await reloadAndRefresh();
        selectEvent(nextEvent ? nextEvent.id : null);
      } catch (err) {
        console.error('Delete failed:', err);
      }
    },
  });
  keyboard.registerAction('event.group', {
    name: 'Group selected events', category: 'Event Actions',
    defaults: ['Ctrl+g'],
    handler: async () => {
      const multiSelectedIds = getMultiSelectedIds();
      const ids = [...multiSelectedIds];
      if (ids.length < 2) return;
      const groupEventId = crypto.randomUUID();
      try {
        for (const id of ids) {
          await updateEvent(id, { group_event_id: groupEventId });
        }
        await reloadAndRefresh();
      } catch (err) { console.error('Group failed:', err); }
    },
  });
  keyboard.registerAction('event.ungroup', {
    name: 'Ungroup selected events', category: 'Event Actions',
    defaults: ['Ctrl+Shift+G'],
    handler: async () => {
      const events = get('events');
      const multiSelectedIds = getMultiSelectedIds();
      const selectedEvents = events.filter(e => multiSelectedIds.has(e.id));
      const groupIds = new Set(selectedEvents.map(e => e.group_event_id).filter(Boolean));
      if (groupIds.size === 0) return;
      try {
        for (const event of events) {
          if (event.group_event_id && groupIds.has(event.group_event_id)) {
            await updateEvent(event.id, { group_event_id: null });
          }
        }
        await reloadAndRefresh();
      } catch (err) { console.error('Ungroup failed:', err); }
    },
  });
  keyboard.registerAction('event.duplicate', {
    name: 'Duplicate selected event', category: 'Event Actions',
    defaults: ['Ctrl+d'],
    handler: async () => {
      const event = getSelectedEvent();
      if (!event) return;
      const s = get('settings'); const suffix = s?.duplicate_suffix_copy !== false ? ` ${s?.duplicate_suffix_text ?? '(copy)'}` : '';
      const { id, created_at, updated_at, deleted_at, ...rest } = event;
      try {
        const dup = await addEvent({ ...rest, title: event.title + suffix });
        await reloadAndRefresh();
        selectEvent(dup.id);
      } catch (err) {
        console.error('Duplicate failed:', err);
      }
    },
  });

  keyboard.registerAction('event.copy-to-date', {
    name: 'Copy event to another date', category: 'Event Actions',
    description: 'Copy the selected event to a different date and open the edit dialog',
    defaults: ['Ctrl+Shift+D'],
    handler: () => {
      const event = getSelectedEvent();
      if (!event) return;
      copyEventToDate(event, reloadAndRefresh);
    },
  });

  keyboard.registerAction('event.context-menu', {
    name: 'Open context menu for selected event', category: 'Event Actions',
    description: 'Open the right-click menu for the focused event',
    defaults: ['ContextMenu'],
    handler: () => {
      const selectedId = get('selectedEventId');
      if (!selectedId) return;
      const block = document.querySelector(`.event-block[data-event-id="${selectedId}"]`);
      if (!block) return;
      const rect = block.getBoundingClientRect();
      block.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      }));
    },
  });

  keyboard.registerAction('event.create-on-day', {
    name: 'Create event on current day', category: 'Event Actions',
    description: 'Open create dialog on the current navigated day',
    defaults: ['Space'],
    handler: () => {
      const day = get('currentDate');
      const now = new Date();
      const start = new Date(day);
      const snap = get('settings')?.event_creation_snap_minutes ?? 15;
      start.setHours(now.getHours(), Math.round(now.getMinutes() / snap) * snap, 0, 0);
      showEventDialog(null, { start }, () => reloadAndRefresh());
    },
  });

  keyboard.registerAction('view.scroll-down', {
    name: 'Scroll view down', category: 'Views',
    defaults: ['Ctrl+j'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      const step = get('settings')?.scroll_step_px ?? 200;
      if (container) container.scrollBy({ top: step, behavior: 'smooth' });
    },
  });

  keyboard.registerAction('view.scroll-up', {
    name: 'Scroll view up', category: 'Views',
    defaults: ['Ctrl+k'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      const step = get('settings')?.scroll_step_px ?? 200;
      if (container) container.scrollBy({ top: -step, behavior: 'smooth' });
    },
  });

  // ── Core event mark toggles (break, all-day) ─────────────────────────────
  // These are core event properties that affect layout — their shortcuts
  // belong in core, not in an extension.

  keyboard.registerAction('event.toggle-break', {
    name: 'Toggle break', category: 'Event Actions',
    defaults: ['Alt+b'],
    handler: async () => {
      const event = getSelectedEvent();
      if (!event) return;
      await updateEvent(event.id, { is_break: !event.is_break });
      await reloadAndRefresh();
    },
  });

  keyboard.registerAction('event.toggle-allday', {
    name: 'Toggle all-day', category: 'Event Actions',
    defaults: ['Alt+a'],
    handler: async () => {
      const event = getSelectedEvent();
      if (!event) return;
      await updateEvent(event.id, { all_day: !event.all_day });
      await reloadAndRefresh();
    },
  });

  // Handle break/all-day toggles inside the event edit dialog
  // (modal overlay blocks keyboard.js, so we use a capture-phase listener)
  const coreToggleDefs = [
    { id: 'event.toggle-break',  checkboxId: 'evt-break' },
    { id: 'event.toggle-allday', checkboxId: 'evt-allday' },
  ];

  let dialogKeyHandler = null;
  bus.on('eventDialog:opened', ({ modal }) => {
    dialogKeyHandler = (e) => {
      const combo = eventToCombo(e);
      if (!combo) return;
      for (const { id, checkboxId } of coreToggleDefs) {
        if (keyboard.getShortcuts(id).includes(combo)) {
          const cb = modal.querySelector(`#${checkboxId}`);
          if (cb) {
            e.preventDefault();
            e.stopPropagation();
            cb.checked = !cb.checked;
            cb.dispatchEvent(new Event('change'));
          }
          return;
        }
      }
    };
    document.addEventListener('keydown', dialogKeyHandler, true);
  });
  bus.on('popup:closed', () => {
    if (dialogKeyHandler) {
      document.removeEventListener('keydown', dialogKeyHandler, true);
      dialogKeyHandler = null;
    }
  });
}
