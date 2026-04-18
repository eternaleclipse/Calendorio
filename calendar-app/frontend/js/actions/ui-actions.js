/**
 * UI toggle action handlers (sidebar, search, settings, shortcuts, trash).
 */

import { showShortcutsDialog } from '../components/shortcuts-dialog.js';
import { showSettingsDialog } from '../components/settings-dialog.js';
import { showTrashDialog } from '../components/trash-panel.js';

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
    defaults: ['Ctrl+Shift+F'],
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

  keyboard.registerAction('search.scope-chord', {
    name: 'Toggle search scope', category: 'Search',
    description: 'Then press T/S/D/C to toggle Title/Desc/Date/Calendar search scope',
    defaults: ['Ctrl+k'],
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
