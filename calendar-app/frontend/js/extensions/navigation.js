/**
 * navigation extension
 *
 * Keyboard shortcuts for navigating between days, weeks, and months.
 */

import { addDays, minutesSinceMidnight } from '../util/date.js';
import { set } from '../state.js';

function selectFirstEventOnDay(calendar, day) {
  if (calendar.getSettings('auto_select_event_on_nav', true) === false) return;

  const dayStr = day.toDateString();
  const sorted = calendar.getVisibleEventsSorted();
  const dayEvents = sorted.filter(e => e.start && new Date(e.start).toDateString() === dayStr);

  let target;

  // If an event is already selected, pick the one with the closest start time
  const selected = calendar.getSelectedEvent();
  if (selected?.start && dayEvents.length > 0) {
    const refMinutes = minutesSinceMidnight(new Date(selected.start));
    target = dayEvents.reduce((best, e) => {
      const eDist = Math.abs(minutesSinceMidnight(new Date(e.start)) - refMinutes);
      const bestDist = Math.abs(minutesSinceMidnight(new Date(best.start)) - refMinutes);
      return eDist < bestDist ? e : best;
    });
  } else if (day.toDateString() === new Date().toDateString()) {
    target = calendar.getInitialEvent('next');
  } else {
    target = dayEvents[0] || null;
  }

  calendar.selectEvent(target ? target.id : null, { recurrenceDate: target?._recurrenceDate || null });
}

function selectFirstEventInView(calendar) {
  if (calendar.getSettings('auto_select_event_on_nav', true) === false) return;
  const first = calendar.getInitialEvent('next');
  calendar.selectEvent(first ? first.id : null, { recurrenceDate: first?._recurrenceDate || null });
}

function navigate(calendar, day, { viewLevel = false } = {}) {
  calendar.emit('navigate', { date: day });
  if (viewLevel) {
    selectFirstEventInView(calendar);
  } else {
    selectFirstEventOnDay(calendar, day);
  }
}

function shiftAnchor(calendar, direction) {
  const view = calendar.getState('currentView');
  if (view === 'nday') {
    const mode = calendar.getSettings('nday_navigation', 'scroll');
    if (mode === 'fixed') {
      const shift = calendar.getState('ndayAnchorShift') || 0;
      set('ndayAnchorShift', shift + direction);
    }
  } else if (view === 'week') {
    const shift = calendar.getState('weekAnchorShift') || 0;
    set('weekAnchorShift', shift + direction);
  }
  navigate(calendar, addDays(calendar.getState('currentDate'), direction), { viewLevel: true });
}

export function activate(calendar) {
  calendar.registerAction('nav.today', {
    name: 'Goto today', category: 'Navigation',
    defaults: ['t'],
    handler: () => navigate(calendar, new Date()),
  });

  calendar.registerAction('nav.prev', {
    name: 'Previous (view unit)', category: 'Navigation',
    description: 'Go back by one unit in the current view',
    defaults: ['Ctrl+ArrowLeft', 'Ctrl+h'],
    handler: () => {
      // Skip when storage panel has focus — storage tab navigation takes over
      // note for future: once we add optional extension dependencies, then
      //  - add "storage" as an optional dependency
      //  - change this line to be "if ('storage' is loaded) and (...)"
      if (calendar.getSelectedEvent()?.extra_data?.storage) return;
      const view = calendar.getState('currentView');
      const current = calendar.getState('currentDate');
      let day;
      if (view === 'month') {
        day = new Date(current);
        day.setMonth(day.getMonth() - 1);
      } else {
        const delta = view === 'week' ? -7 : view === 'nday' ? -calendar.getState('ndayCount') : -1;
        day = addDays(current, delta);
      }
      navigate(calendar, day, { viewLevel: true });
    },
  });

  calendar.registerAction('nav.next', {
    name: 'Next (view unit)', category: 'Navigation',
    description: 'Go forward by one unit in the current view',
    defaults: ['Ctrl+ArrowRight', 'Ctrl+l'],
    handler: () => {
      // Skip when storage panel has focus — storage tab navigation takes over
      // note for future: once we add optional extension dependencies, then
      //  - add "storage" as an optional dependency
      //  - change this line to be "if ('storage' is loaded) and (...)"
      if (calendar.getSelectedEvent()?.extra_data?.storage) return;
      const view = calendar.getState('currentView');
      const current = calendar.getState('currentDate');
      let day;
      if (view === 'month') {
        day = new Date(current);
        day.setMonth(day.getMonth() + 1);
      } else {
        const delta = view === 'week' ? 7 : view === 'nday' ? calendar.getState('ndayCount') : 1;
        day = addDays(current, delta);
      }
      navigate(calendar, day, { viewLevel: true });
    },
  });

  calendar.registerAction('nav.prev-day', {
    name: 'Previous day', category: 'Navigation',
    defaults: ['ArrowLeft', 'h'],
    handler: () => navigate(calendar, addDays(calendar.getState('currentDate'), -1)),
  });

  calendar.registerAction('nav.next-day', {
    name: 'Next day', category: 'Navigation',
    defaults: ['ArrowRight', 'l'],
    handler: () => navigate(calendar, addDays(calendar.getState('currentDate'), 1)),
  });

  calendar.registerAction('nav.reset-shift', {
    name: 'Reset view shift', category: 'Navigation',
    description: 'Reset the view anchor shift back to default alignment',
    defaults: [],
    handler: () => {
      const view = calendar.getState('currentView');
      if (view === 'nday') set('ndayAnchorShift', 0);
      else if (view === 'week') set('weekAnchorShift', 0);
      calendar.emit('navigate', { date: calendar.getState('currentDate') });
    },
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('.shift-indicator')) calendar.fireAction('nav.reset-shift');
  });

  calendar.registerAction('nav.shift-prev', {
    name: 'Shift view back 1 day', category: 'Navigation',
    description: 'Shift view anchor back by 1 day (N-day fixed mode: shifts block; week: shifts week start)',
    defaults: ['Alt+Shift+ArrowLeft', 'Alt+Shift+h'],
    handler: () => shiftAnchor(calendar, -1),
  });

  calendar.registerAction('nav.shift-next', {
    name: 'Shift view forward 1 day', category: 'Navigation',
    description: 'Shift view anchor forward by 1 day (N-day fixed mode: shifts block; week: shifts week start)',
    defaults: ['Alt+Shift+ArrowRight', 'Alt+Shift+l'],
    handler: () => shiftAnchor(calendar, 1),
  });
}
