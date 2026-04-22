/**
 * navigation extension
 *
 * Keyboard shortcuts for navigating between days, weeks, and months.
 */

import { addDays } from '../util/date.js';

function selectFirstEventOnDay(calendar, day) {
  if (calendar.getSettings('auto_select_event_on_nav', true) === false) return;
  const isToday = day.toDateString() === new Date().toDateString();
  if (isToday) {
    const first = calendar.getInitialEvent('next');
    calendar.selectEvent(first ? first.id : null, { recurrenceDate: first?._recurrenceDate || null });
    return;
  }
  const dayStr = day.toDateString();
  const sorted = calendar.getVisibleEventsSorted();
  const first = sorted.find(e => e.start && new Date(e.start).toDateString() === dayStr);
  calendar.selectEvent(first ? first.id : null, { recurrenceDate: first?._recurrenceDate || null });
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

export function activate(calendar) {
  calendar.registerAction('nav.today', {
    name: 'Go to today', category: 'Navigation',
    defaults: ['t'],
    handler: () => navigate(calendar, new Date()),
  });

  calendar.registerAction('nav.prev', {
    name: 'Previous (view unit)', category: 'Navigation',
    description: 'Go back by one unit in the current view',
    defaults: ['Shift+ArrowLeft', 'Shift+h'],
    handler: () => {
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
    defaults: ['Shift+ArrowRight', 'Shift+l'],
    handler: () => {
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
}
