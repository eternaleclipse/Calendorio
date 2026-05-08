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
import { isNarrowScreen } from '../util/platform.js';

export const css_files = ['search_panel.css'];
export const dependencies = ['search_panel_ui'];

export function activate(calendar) {
  const wrapper = document.createElement('div');
  const panel = createSearchPanel(wrapper, {
    onEventClick: (event) => {
      // For recurrence instances, resolve the base event for the dialog
      let baseEvent = event;
      let recurrenceDate = null;
      if (event._isRecurrenceInstance) {
        baseEvent = calendar.getState('events').find(e => e.id === event._recurrenceParentId) || event;
        recurrenceDate = event._recurrenceDate;
      }
      calendar.selectEvent(baseEvent.id, { recurrenceDate });
      calendar.emit('navigate', { date: new Date(event.start) });
      calendar.showEventDialog(baseEvent, {}, () => calendar.reloadData());
    },
    onResultNavigate: (event) => {
      // Select the event in the view and navigate to its date
      const recurrenceDate = event._isRecurrenceInstance ? event._recurrenceDate : null;
      calendar.selectEvent(event.id, { recurrenceDate });
      calendar.emit('navigate', { date: new Date(event.start) });
    },
    onResultContextMenu: (event, x, y) => {
      // Open context menu at the search result's position
      const recurrenceDate = event._isRecurrenceInstance ? event._recurrenceDate : null;
      calendar.selectEvent(event.id, { recurrenceDate });
      calendar.emit('navigate', { date: new Date(event.start) });
      // Dispatch synthetic contextmenu on the event block (or at coordinates if not visible)
      requestAnimationFrame(() => {
        const selector = recurrenceDate
          ? `.event-block[data-event-id="${event.id}"][data-recurrence-date="${recurrenceDate}"]`
          : `.event-block[data-event-id="${event.id}"]`;
        const block = document.querySelector(selector);
        const target = block || document.getElementById('calendar-container');
        target.dispatchEvent(new MouseEvent('contextmenu', {
          bubbles: true, cancelable: true,
          clientX: x, clientY: y,
        }));
      });
    },
    onSelectAllResults: () => selectAllSearchResults(),
    onTrashResultContextMenu: (event, x, y) => {
      const items = [
        { label: 'Restore', action: async () => {
          await calendar.restoreEvent(event.id);
          await calendar.reloadData();
          calendar.showToast('Event restored', { type: 'success', duration: 2000 });
        }},
      ];
      const extensionItems = [];
      calendar.emit('contextMenu:opening', { context: 'trash', event, items: extensionItems });
      if (extensionItems.length) {
        items.push('separator', ...extensionItems);
      }
      items.push('separator');
      items.push({ label: 'Permanently Delete', danger: true, action: async () => {
        await calendar.permanentlyDeleteEvent(event.id);
        await calendar.reloadData();
      }});
      calendar.showContextMenu(x, y, items);
    },
  });

  calendar.registerSidebarPanel(wrapper);

  // Keep search results fresh when event data changes
  calendar.subscribe('events', () => panel.update?.());

  // ── Search keyboard shortcuts ──

  function ensureSidebarOpen() {
    const sidebar = document.getElementById('calendar-panel');
    if (sidebar.classList.contains('collapsed')) sidebar.classList.remove('collapsed');
    if (isNarrowScreen() && !sidebar.classList.contains('open')) sidebar.classList.add('open');
  }

  calendar.registerAction('ui.search', {
    name: 'Search events', category: 'UI',
    zone: ['global'],
    defaults: ['/', 'Ctrl+f'],
    handler: () => { ensureSidebarOpen(); panel.focusFuzzy(); },
  });

  calendar.registerAction('ui.search-regex', {
    name: 'Search events (regex)', category: 'UI',
    zone: ['global'],
    defaults: ['Ctrl+Shift+f'],
    handler: () => { ensureSidebarOpen(); panel.focusRegex(); },
  });

  // ── Search scope toggles ──

  calendar.registerAction('search.scope-title', {
    name: 'Toggle Title search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+Shift+t'],
    handler: () => panel.toggleScope('title'),
  });
  calendar.registerAction('search.scope-desc', {
    name: 'Toggle Description search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+Shift+s'],
    handler: () => panel.toggleScope('desc'),
  });
  calendar.registerAction('search.scope-date', {
    name: 'Toggle Date search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+Shift+d'],
    handler: () => panel.toggleScope('date'),
  });
  calendar.registerAction('search.scope-cal', {
    name: 'Toggle Calendar search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+Shift+c'],
    handler: () => panel.toggleScope('cal'),
  });
  calendar.registerAction('search.scope-trash', {
    name: 'Toggle Trash search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+Shift+r'],
    handler: () => panel.toggleScope('trash'),
  });

  calendar.registerAction('search.scope-chord', {
    name: 'Search scope chord prefix', category: 'Search',
    description: 'Then press T/S/D/C/R/O to toggle a search scope',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+b'],
    handler: () => {
      calendar.startCapture((combo) => {
        const ch = combo.toLowerCase();
        if (ch === 't') panel.toggleScope('title');
        else if (ch === 's') panel.toggleScope('desc');
        else if (ch === 'd') panel.toggleScope('date');
        else if (ch === 'c') panel.toggleScope('cal');
        else if (ch === 'r') panel.toggleScope('trash');
        else if (ch === 'o') panel.toggleScope('storage');
      });
    },
  });

  // ── Dynamic scope registration from extensions ──

  calendar.on('search:registerScope', ({ key, label, hoverText, defaultOn }) => {
    panel.addScope?.(key, label, defaultOn ?? false, hoverText);
  });

  // ── Date range shortcuts ──

  calendar.registerAction('search.toggle-date-range', {
    name: 'Toggle date range filter', category: 'Search',
    description: 'Switch between searching all events or today ± N days',
    zone: ['sidebar/searchPanel'],
    defaults: [],
    handler: () => panel.toggleDateRange(),
  });

  calendar.registerAction('search.date-range-increase', {
    name: 'Increase search date range', category: 'Search',
    description: 'Widen date range by 1 day (auto-enables filter)',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+]'],
    handler: () => panel.adjustDateRange(1),
  });

  calendar.registerAction('search.date-range-decrease', {
    name: 'Decrease search date range', category: 'Search',
    description: 'Narrow date range by 1 day (auto-enables filter)',
    zone: ['sidebar/searchPanel'],
    defaults: ['Alt+['],
    handler: () => panel.adjustDateRange(-1),
  });

  // ── Select all search results ──

  function selectAllSearchResults() {
    const ids = panel.getResultIds();
    if (!ids || ids.length === 0) return;
    calendar.selectEvents(ids);
    calendar.showToast(`Selected ${ids.length} events`, { type: 'info', duration: 2000 });
  }

  calendar.registerAction('event.select-all-results', {
    name: 'Select all search results', category: 'Search',
    description: 'Add all visible search results to multi-selection',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+Enter'],
    handler: () => selectAllSearchResults(),
  });

  // ── Extend event toggles into search panel ──
  // When navigating search results, the event is selected in the view.
  // These toggles let the user modify the selected event without leaving search.
  const extendToSearch = [
    'event.toggle-break', 'event.toggle-allday',
    'event.toggle-uncertain', 'event.toggle-background',
  ];
  for (const id of extendToSearch) calendar.addActionZone(id, 'sidebar/searchPanel');
}
