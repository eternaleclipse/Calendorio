/**
 * event_navigation extension
 *
 * Keyboard shortcuts for navigating between events:
 * next/prev event, next/prev in same day, deselect.
 */

export function activate(calendar) {
  calendar.registerAction('event.next', {
    name: 'Select next event', category: 'Event Navigation',
    zone: ['mainView'],
    defaults: ['ArrowDown', 'j'],
    handler: () => calendar.selectNextEvent(),
  });

  calendar.registerAction('event.prev', {
    name: 'Select previous event', category: 'Event Navigation',
    zone: ['mainView'],
    defaults: ['ArrowUp', 'k'],
    handler: () => calendar.selectPrevEvent(),
  });

  calendar.registerAction('event.deselect', {
    name: 'Deselect event', category: 'Event Navigation',
    zone: ['mainView', 'storageArea'],
    defaults: ['Escape'],
    handler: () => calendar.selectEvent(null),
  });

  calendar.registerAction('event.next-in-day', {
    name: 'Select next event (same day)', category: 'Event Navigation',
    zone: ['mainView'],
    defaults: ['Tab'],
    handler: () => {
      const currentId = calendar.getState('selectedEventId');
      if (!currentId) { calendar.selectNextEvent(); return; }

      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { calendar.selectNextEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) return;

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const nextIdx = idx + 1;
      const wraps = calendar.getSettings('tab_wraps_in_day') !== false;
      if (nextIdx >= sameDayEvents.length) {
        if (!wraps) return;
        const e = sameDayEvents[0];
        calendar.selectEvent(e.id, { recurrenceDate: e._recurrenceDate || null });
      } else {
        const e = sameDayEvents[nextIdx];
        calendar.selectEvent(e.id, { recurrenceDate: e._recurrenceDate || null });
      }
    },
  });

  calendar.registerAction('event.prev-in-day', {
    name: 'Select previous event (same day)', category: 'Event Navigation',
    zone: ['mainView'],
    defaults: ['Shift+Tab'],
    handler: () => {
      const currentId = calendar.getState('selectedEventId');
      if (!currentId) { calendar.selectPrevEvent(); return; }

      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { calendar.selectPrevEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) return;

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const wraps = calendar.getSettings('tab_wraps_in_day') !== false;
      if (idx <= 0) {
        if (!wraps) return;
        const e = sameDayEvents[sameDayEvents.length - 1];
        calendar.selectEvent(e.id, { recurrenceDate: e._recurrenceDate || null });
      } else {
        const e = sameDayEvents[idx - 1];
        calendar.selectEvent(e.id, { recurrenceDate: e._recurrenceDate || null });
      }
    },
  });

  // ── Multi-selection navigation ──

  calendar.registerAction('event.multi-hover-next', {
    name: 'Hover next event (preserve selection)', category: 'Multi-Selection',
    zone: ['mainView'],
    defaults: ['Alt+ArrowDown'],
    handler: () => calendar.selectNextEvent({ preserveMulti: true }),
  });

  calendar.registerAction('event.multi-hover-prev', {
    name: 'Hover previous event (preserve selection)', category: 'Multi-Selection',
    zone: ['mainView'],
    defaults: ['Alt+ArrowUp'],
    handler: () => calendar.selectPrevEvent({ preserveMulti: true }),
  });

  calendar.registerAction('event.multi-select-toggle', {
    name: 'Toggle event in multi-selection', category: 'Multi-Selection',
    zone: ['mainView'],
    defaults: ['Alt+Space'],
    handler: () => {
      const currentId = calendar.getState('selectedEventId');
      if (!currentId) return;
      const recurrenceDate = calendar.getState('selectedRecurrenceDate');
      calendar.selectEvent(currentId, { addToMulti: true, recurrenceDate });
    },
  });

  calendar.registerAction('event.multi-select-next', {
    name: 'Extend selection to next event', category: 'Multi-Selection',
    zone: ['mainView'],
    defaults: ['Alt+Shift+ArrowDown'],
    handler: () => calendar.selectNextEvent({ forceAdd: true }),
  });

  calendar.registerAction('event.multi-select-prev', {
    name: 'Extend selection to previous event', category: 'Multi-Selection',
    zone: ['mainView'],
    defaults: ['Alt+Shift+ArrowUp'],
    handler: () => calendar.selectPrevEvent({ forceAdd: true }),
  });
}
