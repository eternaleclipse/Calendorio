/**
 * search_panel extension
 *
 * A single powerful search bar shown in an on-demand overlay (Ctrl+F, or "/";
 * Ctrl+Shift+F for regex), not a permanent sidebar panel. It searches every
 * scope by default (title, description, date, calendar). The overlay closes on
 * Escape, a backdrop click, or when a result is opened.
 *
 * The extension builds the panel, mounts it in the overlay, and subscribes to
 * event data changes so results stay current while open.
 */

import { createSearchPanel } from './ui.js';
import { el } from '../../util/dom.js';

export function activate(calendar) {
  // The search panel lives in an on-demand overlay (Ctrl+F), not the sidebar.
  // `.search-panel-wrapper` makes the keyboard zone (scope shortcuts) resolve.
  const wrapper = el('div', { class: 'search-panel-wrapper' });
  const panel = createSearchPanel(wrapper, {
    onEventClick: (event) => {
      closeSearch();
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

  // ── Overlay: a single powerful search bar, opened on demand ──

  const overlay = el('div', { class: 'search-overlay hidden' }, [
    el('div', { class: 'search-dialog' }, [wrapper]),
  ]);
  document.body.appendChild(overlay);

  function isOpen() { return !overlay.classList.contains('hidden'); }

  function openSearch(mode) {
    overlay.classList.remove('hidden');
    if (mode === 'regex') panel.focusRegex(); else panel.focusFuzzy();
    panel.selectInput?.();
  }

  function closeSearch() {
    if (!isOpen()) return;
    overlay.classList.add('hidden');
    // Return focus to the calendar grid so activeZone re-resolves to mainView
    // and keyboard shortcuts (d/m/y/*/arrows) resume working.
    const main = document.getElementById('calendar-container');
    if (main) {
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      main.focus({ preventScroll: true });
    }
  }

  // Close on backdrop click and on Escape (capture, so it beats the input's
  // own Escape-to-clear handler — one Escape always dismisses the bar).
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeSearch(); });
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeSearch(); }
  }, true);

  // Keep search results fresh when event data changes
  calendar.subscribe('events', () => panel.update?.());

  // ── Search keyboard shortcuts ──

  calendar.registerAction('ui.search', {
    name: 'Search events', category: 'UI',
    zone: ['global'],
    defaults: ['/', 'Ctrl+f'],
    handler: () => openSearch('fuzzy'),
  });

  calendar.registerAction('ui.search-regex', {
    name: 'Search events (regex)', category: 'UI',
    zone: ['global'],
    defaults: ['Ctrl+Shift+f'],
    handler: () => openSearch('regex'),
  });

  // ── Search scope toggles ──

  calendar.registerAction('search.scope-title', {
    name: 'Toggle Title search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+t'],
    handler: () => panel.toggleScope('title'),
  });
  calendar.registerAction('search.scope-desc', {
    name: 'Toggle Description search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+s'],
    handler: () => panel.toggleScope('desc'),
  });
  calendar.registerAction('search.scope-date', {
    name: 'Toggle Date search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+d'],
    handler: () => panel.toggleScope('date'),
  });
  calendar.registerAction('search.scope-cal', {
    name: 'Toggle Calendar search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+c'],
    handler: () => panel.toggleScope('cal'),
  });
  calendar.registerAction('search.scope-trash', {
    name: 'Toggle Trash search scope', category: 'Search',
    zone: ['sidebar/searchPanel'],
    defaults: ['Ctrl+r'],
    handler: () => panel.toggleScope('trash'),
  });

  // ── Dynamic scope registration from extensions ──

  calendar.on('search:registerScope', ({ key, label, hoverText, defaultOn, shortcuts, filter }) => {
    panel.addScope?.(key, label, defaultOn ?? false, hoverText, filter);
    calendar.registerAction(`search.scope-${key}`, {
      name: `Toggle ${label.replace(/\[|\]/g, '')} search scope`, category: 'Search',
      zone: ['sidebar/searchPanel'],
      defaults: shortcuts ?? [],
      handler: () => panel.toggleScope(key),
    });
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
