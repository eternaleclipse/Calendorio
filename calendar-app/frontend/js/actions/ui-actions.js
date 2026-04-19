/**
 * UI toggle action handlers (sidebar, search, settings, shortcuts, trash).
 */

import { showShortcutsDialog } from '../components/shortcuts-dialog.js';
import { showSettingsDialog } from '../components/settings-dialog.js';
import { showTrashDialog } from '../components/trash-panel.js';
import { resetModalPosition } from '../util/dom.js';

let shortcutsDialogOpen = false;

export function register(keyboard, { reloadAndRefresh, renderView, getSearchPanel, toggleSidebar }) {
  keyboard.registerAction('ui.toggle-sidebar', {
    name: 'Toggle sidebar', category: 'UI',
    defaults: ['b'],
    handler: toggleSidebar,
  });

  keyboard.registerAction('ui.shortcuts', {
    name: 'Keyboard shortcuts', category: 'UI',
    description: 'Open the shortcut customization dialog',
    defaults: ['Shift+?', 'Ctrl+/'],
    handler: () => {
      if (shortcutsDialogOpen) return;
      shortcutsDialogOpen = true;
      showShortcutsDialog(() => { shortcutsDialogOpen = false; });
    },
  });

  keyboard.registerAction('ui.search', {
    name: 'Search events', category: 'UI',
    defaults: ['/', 'Ctrl+f'],
    handler: () => {
      const sidebar = document.getElementById('group-panel');
      if (sidebar.classList.contains('collapsed')) sidebar.classList.remove('collapsed');
      if (window.innerWidth <= 768 && !sidebar.classList.contains('open')) sidebar.classList.add('open');
      getSearchPanel()?.focus();
    },
  });

  keyboard.registerAction('ui.goto-event', {
    name: 'Goto event (search)', category: 'UI',
    description: 'Focus event search and navigate to the selected result',
    defaults: ['Ctrl+p'],
    handler: () => {
      const sidebar = document.getElementById('group-panel');
      if (sidebar.classList.contains('collapsed')) sidebar.classList.remove('collapsed');
      if (window.innerWidth <= 768 && !sidebar.classList.contains('open')) sidebar.classList.add('open');
      getSearchPanel()?.focus();
    },
  });

  keyboard.registerAction('ui.search-regex', {
    name: 'Search events (regex)', category: 'UI',
    defaults: ['Ctrl+Shift+f'],
    handler: () => {
      const sidebar = document.getElementById('group-panel');
      if (sidebar.classList.contains('collapsed')) sidebar.classList.remove('collapsed');
      if (window.innerWidth <= 768 && !sidebar.classList.contains('open')) sidebar.classList.add('open');
      getSearchPanel()?.focusRegex();
    },
  });

  keyboard.registerAction('ui.settings', {
    name: 'Settings', category: 'UI',
    defaults: ['Ctrl+,'],
    handler: () => showSettingsDialog(() => { reloadAndRefresh(); renderView(); }),
  });

  keyboard.registerAction('ui.trash', {
    name: 'Open trash', category: 'UI',
    defaults: [],
    handler: () => showTrashDialog(() => reloadAndRefresh()),
  });

  keyboard.registerAction('ui.refresh', {
    name: 'Refresh view', category: 'UI',
    defaults: ['r'],
    handler: async () => { await reloadAndRefresh(); renderView(); },
  });

  keyboard.registerAction('ui.reset-popup-position', {
    name: 'Reset popup position', category: 'UI',
    description: 'Reset the currently open popup to its default centered position',
    defaults: ['Ctrl+r'],
    handler: () => {
      const overlay = document.getElementById('modal-overlay');
      if (overlay && !overlay.classList.contains('hidden')) {
        const modal = overlay.querySelector('.modal');
        if (modal) resetModalPosition(modal);
      }
    },
  });

  // ── Search scope toggles ──
  // Each scope is its own customizable action. The chord prefix (Ctrl+B)
  // provides a convenient way to access them via a two-key sequence.

  keyboard.registerAction('search.scope-title', {
    name: 'Toggle Title search scope', category: 'Search',
    defaults: [],
    handler: () => getSearchPanel()?.toggleScope('title'),
  });
  keyboard.registerAction('search.scope-desc', {
    name: 'Toggle Description search scope', category: 'Search',
    defaults: [],
    handler: () => getSearchPanel()?.toggleScope('desc'),
  });
  keyboard.registerAction('search.scope-date', {
    name: 'Toggle Date search scope', category: 'Search',
    defaults: [],
    handler: () => getSearchPanel()?.toggleScope('date'),
  });
  keyboard.registerAction('search.scope-cal', {
    name: 'Toggle Calendar search scope', category: 'Search',
    defaults: [],
    handler: () => getSearchPanel()?.toggleScope('cal'),
  });
  keyboard.registerAction('search.scope-trash', {
    name: 'Toggle Trash search scope', category: 'Search',
    defaults: [],
    handler: () => getSearchPanel()?.toggleScope('trash'),
  });

  keyboard.registerAction('search.scope-chord', {
    name: 'Search scope chord prefix', category: 'Search',
    description: 'Then press T/S/D/C/R to toggle a search scope',
    defaults: ['Ctrl+b'],
    handler: () => {
      keyboard.startCapture((combo) => {
        const ch = combo.toLowerCase();
        const panel = getSearchPanel();
        if (ch === 't') panel?.toggleScope('title');
        else if (ch === 's') panel?.toggleScope('desc');
        else if (ch === 'd') panel?.toggleScope('date');
        else if (ch === 'c') panel?.toggleScope('cal');
        else if (ch === 'r') panel?.toggleScope('trash');
      });
    },
  });
}
