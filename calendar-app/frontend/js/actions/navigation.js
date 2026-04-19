/**
 * Navigation action handlers.
 */

import { get, set, getSettings } from '../state.js';
import { addDays } from '../util/date.js';
import { selectEvent, getVisibleEventsSorted } from '../core/selection.js';

function selectFirstEventOnDay(day) {
  if ((getSettings()?.auto_select_event_on_nav ?? true) === false) return;
  const dayStr = day.toDateString();
  const sorted = getVisibleEventsSorted();
  const first = sorted.find(e => e.start && new Date(e.start).toDateString() === dayStr);
  selectEvent(first ? first.id : null);
}

export function register(keyboard, { renderView }) {
  keyboard.registerAction('nav.today', {
    name: 'Go to today', category: 'Navigation',
    defaults: ['t'],
    handler: () => { set('currentDate', new Date()); renderView(); },
  });

  keyboard.registerAction('nav.prev', {
    name: 'Previous (view unit)', category: 'Navigation',
    description: 'Go back by one unit in the current view',
    defaults: ['Shift+ArrowLeft', 'Shift+H'],
    handler: () => {
      const view = get('currentView');
      const current = get('currentDate');
      let day;
      if (view === 'month') {
        day = new Date(current);
        day.setMonth(day.getMonth() - 1);
      } else {
        const delta = view === 'week' ? -7 : view === 'nday' ? -(get('ndayCount') || 3) : -1;
        day = addDays(current, delta);
      }
      set('currentDate', day);
      renderView();
      selectFirstEventOnDay(day);
    },
  });

  keyboard.registerAction('nav.next', {
    name: 'Next (view unit)', category: 'Navigation',
    description: 'Go forward by one unit in the current view',
    defaults: ['Shift+ArrowRight', 'Shift+L'],
    handler: () => {
      const view = get('currentView');
      const current = get('currentDate');
      let day;
      if (view === 'month') {
        day = new Date(current);
        day.setMonth(day.getMonth() + 1);
      } else {
        const delta = view === 'week' ? 7 : view === 'nday' ? (get('ndayCount') || 3) : 1;
        day = addDays(current, delta);
      }
      set('currentDate', day);
      renderView();
      selectFirstEventOnDay(day);
    },
  });

  keyboard.registerAction('nav.prev-day', {
    name: 'Previous day', category: 'Navigation',
    defaults: ['ArrowLeft', 'h'],
    handler: () => {
      const day = addDays(get('currentDate'), -1);
      set('currentDate', day);
      renderView();
      selectFirstEventOnDay(day);
    },
  });

  keyboard.registerAction('nav.next-day', {
    name: 'Next day', category: 'Navigation',
    defaults: ['ArrowRight', 'l'],
    handler: () => {
      const day = addDays(get('currentDate'), 1);
      set('currentDate', day);
      renderView();
      selectFirstEventOnDay(day);
    },
  });
}
