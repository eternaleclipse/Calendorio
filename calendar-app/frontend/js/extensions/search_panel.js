/**
 * search_panel extension
 *
 * Registers the event search panel into the sidebar.
 * Previously this was wired up directly in app.js.
 *
 * The extension creates the panel, registers it at the top of the sidebar
 * via calendar.registerSidebarPanel(), and subscribes to event data changes
 * so the results stay current.
 */

import { createSearchPanel } from './search_panel_ui.js';

export function activate(calendar) {
  const wrapper = document.createElement('div');
  const panel = createSearchPanel(wrapper, {
    onEventClick: (event) => {
      calendar.selectEvent(event.id);
      calendar.emit('navigate', { date: new Date(event.start) });
      calendar.showEventDialog(event, {}, () => calendar.reloadData());
    },
    onResultNavigate: (event) => {
      // Select the event in the view and navigate to its date
      calendar.selectEvent(event.id);
      calendar.emit('navigate', { date: new Date(event.start) });
    },
    onResultContextMenu: (event, x, y) => {
      // Open context menu at the search result's position
      calendar.selectEvent(event.id);
      calendar.emit('navigate', { date: new Date(event.start) });
      // Dispatch synthetic contextmenu on the event block (or at coordinates if not visible)
      requestAnimationFrame(() => {
        const block = document.querySelector(`.event-block[data-event-id="${event.id}"]`);
        const target = block || document.getElementById('calendar-container');
        target.dispatchEvent(new MouseEvent('contextmenu', {
          bubbles: true, cancelable: true,
          clientX: x, clientY: y,
        }));
      });
    },
  });

  calendar.registerSidebarPanel(wrapper);

  // Expose the panel reference so ui-actions.js keyboard shortcuts can call focus() etc.
  calendar.emit('searchPanel:mounted', { panel });

  // Keep search results fresh when event data changes
  calendar.subscribe('events', () => panel.update?.());
}
