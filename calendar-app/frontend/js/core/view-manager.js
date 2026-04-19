/**
 * View manager.
 *
 * Registry of view factories, renders/refreshes the active view.
 */

import { get, set } from '../state.js';
import { bus } from '../util/event-bus.js';
import { createWeekView } from '../views/week.js';
import { createDayView } from '../views/day.js';
import { createNDayView } from '../views/nday.js';
import { createMonthView } from '../views/month.js';

let currentViewInstance = null;
let headerBar = null;

// Built-in view factories. Extensions can add more via registerView().
const viewFactories = new Map();

viewFactories.set('day', (container, callbacks) =>
  createDayView(container, callbacks));

viewFactories.set('nday', (container, callbacks) => {
  const numDays = get('ndayCount') || 3;
  return createNDayView(container, numDays, callbacks);
});

viewFactories.set('week', (container, callbacks) =>
  createWeekView(container, callbacks));

viewFactories.set('month', (container, callbacks) =>
  createMonthView(container, {
    onEventClick: callbacks.onEventClick,
    onDayClick: (day) => {
      set('currentDate', day);
      set('currentView', 'day');
      renderView(callbacks);
    },
  }));

export function registerView(id, factory) {
  viewFactories.set(id, factory);
}

export function setHeaderBar(hb) {
  headerBar = hb;
}

export function getCurrentView() {
  return currentViewInstance;
}

export function renderView(callbacks) {
  const container = document.getElementById('calendar-container');
  const viewType = get('currentView');

  if (currentViewInstance) currentViewInstance.destroy();

  const factory = viewFactories.get(viewType);
  if (factory) {
    currentViewInstance = factory(container, callbacks);
  } else {
    currentViewInstance = createWeekView(container, callbacks);
  }

  if (headerBar && currentViewInstance.getTitle) {
    headerBar.updateTitle(currentViewInstance.getTitle());
  }

  bus.emit('view:rendered', { viewType, container });

  // Restore visual selection
  const selId = get('selectedEventId');
  if (selId) {
    requestAnimationFrame(() => {
      bus.emit('selection:restore');
    });
  }
}

export function refreshView() {
  if (currentViewInstance) {
    currentViewInstance.update();
    if (headerBar && currentViewInstance.getTitle) {
      headerBar.updateTitle(currentViewInstance.getTitle());
    }
  }
  const selId = get('selectedEventId');
  if (selId) {
    requestAnimationFrame(() => {
      bus.emit('selection:restore');
    });
  }
}
