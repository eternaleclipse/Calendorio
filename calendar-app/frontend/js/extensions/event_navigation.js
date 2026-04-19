/**
 * event_navigation extension
 *
 * Keyboard shortcuts for navigating between events:
 * next/prev event, next/prev in same day, deselect.
 */

export function activate(calendar) {
  calendar.registerAction('event.next', {
    name: 'Select next event', category: 'Event Navigation',
    defaults: ['ArrowDown', 'j'],
    handler: () => calendar.selectNextEvent(),
  });

  calendar.registerAction('event.prev', {
    name: 'Select previous event', category: 'Event Navigation',
    defaults: ['ArrowUp', 'k'],
    handler: () => calendar.selectPrevEvent(),
  });

  calendar.registerAction('event.deselect', {
    name: 'Deselect event', category: 'Event Navigation',
    defaults: ['Escape'],
    handler: () => calendar.selectEvent(null),
  });

  calendar.registerAction('event.next-in-day', {
    name: 'Next event (same day)', category: 'Event Navigation',
    defaults: ['Tab'],
    handler: () => {
      const currentId = calendar.getState('selectedEventId');
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      if (!currentId) { calendar.selectEvent(sorted[0].id); return; }

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { calendar.selectNextEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) { calendar.selectNextEvent(); return; }

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const nextIdx = (idx + 1) % sameDayEvents.length;
      calendar.selectEvent(sameDayEvents[nextIdx].id);
    },
  });

  calendar.registerAction('event.prev-in-day', {
    name: 'Previous event (same day)', category: 'Event Navigation',
    defaults: ['Shift+Tab'],
    handler: () => {
      const currentId = calendar.getState('selectedEventId');
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      if (!currentId) { calendar.selectEvent(sorted[sorted.length - 1].id); return; }

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { calendar.selectPrevEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) { calendar.selectPrevEvent(); return; }

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const prevIdx = (idx - 1 + sameDayEvents.length) % sameDayEvents.length;
      calendar.selectEvent(sameDayEvents[prevIdx].id);
    },
  });
}
