/**
 * Event CRUD and navigation action handlers.
 */

import { state } from '../state.js';
import { storage } from '../storage.js';
import { showEventDialog } from '../components/event-dialog.js';
import { selectEvent, selectNextEvent, selectPrevEvent, getSelectedEvent, getVisibleEventsSorted, getMultiSelectedIds } from '../core/selection.js';

export function register(keyboard, { reloadAndRefresh, renderView }) {
  // View switching
  keyboard.registerAction('view.day', {
    name: 'Day view', category: 'Views',
    defaults: ['d'],
    handler: () => { state.set('currentView', 'day'); renderView(); },
  });
  keyboard.registerAction('view.nday', {
    name: 'N-day view', category: 'Views',
    defaults: ['3'],
    handler: () => { state.set('currentView', 'nday'); renderView(); },
  });
  keyboard.registerAction('view.week', {
    name: 'Week view', category: 'Views',
    defaults: ['w'],
    handler: () => { state.set('currentView', 'week'); renderView(); },
  });
  keyboard.registerAction('view.month', {
    name: 'Month view', category: 'Views',
    defaults: ['m'],
    handler: () => { state.set('currentView', 'month'); renderView(); },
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
      const currentId = state.get('selectedEventId');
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
      const currentId = state.get('selectedEventId');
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
      start.setMinutes(Math.round(start.getMinutes() / 15) * 15, 0, 0);
      const end = new Date(start.getTime() + 60 * 60000);
      showEventDialog(null, { start, end }, () => reloadAndRefresh());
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
      const settings = state.get('settings');
      if (settings?.confirm_delete) {
        if (!confirm(`Delete "${event.title || '(no title)'}"?`)) return;
      }
      // Find next/prev event to select after deletion
      const sorted = getVisibleEventsSorted();
      const idx = sorted.findIndex(e => e.id === event.id);
      const nextEvent = sorted[idx + 1] || sorted[idx - 1] || null;
      try {
        await storage.deleteEvent(event.id);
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
          await storage.updateEvent(id, { group_event_id: groupEventId });
        }
        await reloadAndRefresh();
      } catch (err) { console.error('Group failed:', err); }
    },
  });
  keyboard.registerAction('event.ungroup', {
    name: 'Ungroup selected events', category: 'Event Actions',
    defaults: ['Ctrl+Shift+G'],
    handler: async () => {
      const events = state.get('events');
      const multiSelectedIds = getMultiSelectedIds();
      const selectedEvents = events.filter(e => multiSelectedIds.has(e.id));
      const groupIds = new Set(selectedEvents.map(e => e.group_event_id).filter(Boolean));
      if (groupIds.size === 0) return;
      try {
        for (const event of events) {
          if (event.group_event_id && groupIds.has(event.group_event_id)) {
            await storage.updateEvent(event.id, { group_event_id: null });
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
      const suffix = state.get('settings')?.duplicate_suffix_copy !== false ? ' (copy)' : '';
      const { id, created_at, updated_at, deleted_at, ...rest } = event;
      try {
        const dup = await storage.addEvent({ ...rest, title: event.title + suffix });
        await reloadAndRefresh();
        selectEvent(dup.id);
      } catch (err) {
        console.error('Duplicate failed:', err);
      }
    },
  });

  keyboard.registerAction('event.context-menu', {
    name: 'Open context menu for selected event', category: 'Event Actions',
    description: 'Open the right-click menu for the focused event',
    defaults: ['ContextMenu'],
    handler: () => {
      const selectedId = state.get('selectedEventId');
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
      const day = state.get('currentDate');
      const now = new Date();
      const start = new Date(day);
      start.setHours(now.getHours(), Math.round(now.getMinutes() / 15) * 15, 0, 0);
      const end = new Date(start.getTime() + 60 * 60000);
      showEventDialog(null, { start, end }, () => reloadAndRefresh());
    },
  });

  keyboard.registerAction('view.scroll-down', {
    name: 'Scroll view down', category: 'Views',
    defaults: ['Ctrl+j'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      if (container) container.scrollBy({ top: 200, behavior: 'smooth' });
    },
  });

  keyboard.registerAction('view.scroll-up', {
    name: 'Scroll view up', category: 'Views',
    defaults: ['Ctrl+k'],
    handler: () => {
      const container = document.getElementById('calendar-container');
      if (container) container.scrollBy({ top: -200, behavior: 'smooth' });
    },
  });
}
