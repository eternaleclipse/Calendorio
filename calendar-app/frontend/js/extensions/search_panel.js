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

import { createSearchPanel } from '../components/search-panel.js';
import { showEventDialog } from '../components/event-dialog.js';
import { selectEvent } from '../core/selection.js';

export function activate(calendar) {
  const wrapper = document.createElement('div');
  const panel = createSearchPanel(wrapper, {
    onEventClick: (event) => {
      selectEvent(event.id);
      calendar.emit('navigate', { date: new Date(event.start) });
      showEventDialog(event, {}, () => calendar.reloadData());
    },
  });

  calendar.registerSidebarPanel(wrapper);

  // Expose the panel reference so ui-actions.js keyboard shortcuts can call focus() etc.
  calendar.emit('searchPanel:mounted', { panel });

  // Keep search results fresh when event data changes
  calendar.subscribe('events', () => panel.update?.());
}
