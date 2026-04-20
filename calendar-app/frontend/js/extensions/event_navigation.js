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
      if (!currentId) { const e = sorted[0]; calendar.selectEvent(e.id, { recurrenceDate: e._recurrenceDate || null }); return; }

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { calendar.selectNextEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) { calendar.selectNextEvent(); return; }

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const nextIdx = idx + 1;
      const wraps = calendar.getSettings('tab_wraps_in_day', true) !== false;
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
    name: 'Previous event (same day)', category: 'Event Navigation',
    defaults: ['Shift+Tab'],
    handler: () => {
      const currentId = calendar.getState('selectedEventId');
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      if (!currentId) { const e = sorted[sorted.length - 1]; calendar.selectEvent(e.id, { recurrenceDate: e._recurrenceDate || null }); return; }

      const current = sorted.find(e => e.id === currentId);
      if (!current || !current.start) { calendar.selectPrevEvent(); return; }

      const currentDay = new Date(current.start).toDateString();
      const sameDayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === currentDay);
      if (sameDayEvents.length <= 1) { calendar.selectPrevEvent(); return; }

      const idx = sameDayEvents.findIndex(e => e.id === currentId);
      const wraps = calendar.getSettings('tab_wraps_in_day', true) !== false;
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

  function findCurrentIndex(sorted) {
    const currentId = calendar.getState('selectedEventId');
    const currentRecDate = calendar.getState('selectedRecurrenceDate');
    if (!currentId) return -1;
    let idx = sorted.findIndex(e =>
      e.id === currentId && (e._recurrenceDate || null) === (currentRecDate || null)
    );
    if (idx === -1) idx = sorted.findIndex(e => e.id === currentId);
    return idx;
  }

  calendar.registerAction('event.multi-hover-next', {
    name: 'Hover next event (preserve selection)', category: 'Multi-Selection',
    defaults: ['Alt+ArrowDown'],
    handler: () => {
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      const idx = findCurrentIndex(sorted);
      if (idx === -1) {
        const e = sorted[0];
        calendar.selectEvent(e.id, { preserveMulti: true, recurrenceDate: e._recurrenceDate || null });
      } else if (idx < sorted.length - 1) {
        const next = sorted[idx + 1];
        calendar.selectEvent(next.id, { preserveMulti: true, recurrenceDate: next._recurrenceDate || null });
      }
    },
  });

  calendar.registerAction('event.multi-hover-prev', {
    name: 'Hover previous event (preserve selection)', category: 'Multi-Selection',
    defaults: ['Alt+ArrowUp'],
    handler: () => {
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      const idx = findCurrentIndex(sorted);
      if (idx === -1) {
        const e = sorted[sorted.length - 1];
        calendar.selectEvent(e.id, { preserveMulti: true, recurrenceDate: e._recurrenceDate || null });
      } else if (idx > 0) {
        const prev = sorted[idx - 1];
        calendar.selectEvent(prev.id, { preserveMulti: true, recurrenceDate: prev._recurrenceDate || null });
      }
    },
  });

  calendar.registerAction('event.multi-select-toggle', {
    name: 'Toggle event in multi-selection', category: 'Multi-Selection',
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
    defaults: ['Alt+Shift+ArrowDown'],
    handler: () => {
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      const idx = findCurrentIndex(sorted);
      if (idx === -1) {
        const e = sorted[0];
        calendar.selectEvent(e.id, { forceAdd: true, recurrenceDate: e._recurrenceDate || null });
      } else if (idx < sorted.length - 1) {
        const next = sorted[idx + 1];
        calendar.selectEvent(next.id, { forceAdd: true, recurrenceDate: next._recurrenceDate || null });
      }
    },
  });

  calendar.registerAction('event.multi-select-prev', {
    name: 'Extend selection to previous event', category: 'Multi-Selection',
    defaults: ['Alt+Shift+ArrowUp'],
    handler: () => {
      const sorted = calendar.getVisibleEventsSorted();
      if (sorted.length === 0) return;
      const idx = findCurrentIndex(sorted);
      if (idx === -1) {
        const e = sorted[sorted.length - 1];
        calendar.selectEvent(e.id, { forceAdd: true, recurrenceDate: e._recurrenceDate || null });
      } else if (idx > 0) {
        const prev = sorted[idx - 1];
        calendar.selectEvent(prev.id, { forceAdd: true, recurrenceDate: prev._recurrenceDate || null });
      }
    },
  });
}
