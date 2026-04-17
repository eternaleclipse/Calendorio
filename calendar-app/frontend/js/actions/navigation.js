/**
 * Navigation action handlers.
 */

import { state } from '../state.js';
import { addDays } from '../util/date.js';
import { selectEvent, getVisibleEventsSorted } from '../core/selection.js';

function selectFirstEventOnDay(day) {
  const dayStr = day.toDateString();
  const sorted = getVisibleEventsSorted();
  const first = sorted.find(e => e.start && new Date(e.start).toDateString() === dayStr);
  selectEvent(first ? first.id : null);
}

export function register(keyboard, { renderView }) {
  keyboard.registerAction('nav.today', {
    name: 'Go to today', category: 'Navigation',
    defaults: ['t'],
    handler: () => { state.set('currentDate', new Date()); renderView(); },
  });

  keyboard.registerAction('nav.prev', {
    name: 'Previous (view unit)', category: 'Navigation',
    description: 'Go back by one unit in the current view',
    defaults: ['ArrowLeft', 'h'],
    handler: () => {
      const view = state.get('currentView');
      const current = state.get('currentDate');
      if (view === 'month') {
        const d = new Date(current);
        d.setMonth(d.getMonth() - 1);
        state.set('currentDate', d);
      } else {
        const delta = view === 'week' ? -7 : view === 'nday' ? -(state.get('ndayCount') || 3) : -1;
        state.set('currentDate', addDays(current, delta));
      }
      renderView();
    },
  });

  keyboard.registerAction('nav.next', {
    name: 'Next (view unit)', category: 'Navigation',
    description: 'Go forward by one unit in the current view',
    defaults: ['ArrowRight', 'l'],
    handler: () => {
      const view = state.get('currentView');
      const current = state.get('currentDate');
      if (view === 'month') {
        const d = new Date(current);
        d.setMonth(d.getMonth() + 1);
        state.set('currentDate', d);
      } else {
        const delta = view === 'week' ? 7 : view === 'nday' ? (state.get('ndayCount') || 3) : 1;
        state.set('currentDate', addDays(current, delta));
      }
      renderView();
    },
  });

  keyboard.registerAction('nav.prev-day', {
    name: 'Previous day', category: 'Navigation',
    defaults: ['Shift+ArrowLeft', 'Shift+H'],
    handler: () => {
      const day = addDays(state.get('currentDate'), -1);
      state.set('currentDate', day);
      renderView();
      selectFirstEventOnDay(day);
    },
  });

  keyboard.registerAction('nav.next-day', {
    name: 'Next day', category: 'Navigation',
    defaults: ['Shift+ArrowRight', 'Shift+L'],
    handler: () => {
      const day = addDays(state.get('currentDate'), 1);
      state.set('currentDate', day);
      renderView();
      selectFirstEventOnDay(day);
    },
  });
}
