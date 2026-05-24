/**
 * ui_shortcuts extension
 *
 * Keyboard shortcuts for UI operations:
 * toggle sidebar, open settings/shortcuts/trash dialogs,
 * refresh view, reset popup position.
 */

import { showShortcutsDialog } from '../../components/shortcuts-dialog.js';
import { showSettingsDialog } from '../../components/settings-dialog.js';
import { resetModalPosition } from '../../util/dom.js';
import { isNarrowScreen } from '../../util/platform.js';
import { bus } from '../../util/event-bus.js';

function ensureSidebarOpen() {
  const sidebar = document.getElementById('calendar-panel');
  if (isNarrowScreen()) sidebar.classList.add('open');
  else sidebar.classList.remove('collapsed');
}

export function activate(calendar) {
  let shortcutsDialogOpen = false;

  calendar.registerAction('ui.toggle-sidebar', {
    name: 'Toggle sidebar', category: 'UI',
    zone: ['global'],
    defaults: ['b'],
    handler: () => {
      const sidebar = document.getElementById('calendar-panel');
      if (isNarrowScreen()) {
        sidebar.classList.toggle('open');
      } else {
        sidebar.classList.toggle('collapsed');
      }
    },
  });

  calendar.registerAction('ui.shortcuts', {
    name: 'Open keyboard shortcuts', category: 'UI',
    description: 'Open the shortcut customization dialog',
    zone: ['global'],
    defaults: ['Shift+?', 'Ctrl+/'],
    handler: () => {
      if (shortcutsDialogOpen) return;
      shortcutsDialogOpen = true;
      showShortcutsDialog(() => { shortcutsDialogOpen = false; });
    },
  });

  calendar.registerAction('ui.settings', {
    name: 'Open settings', category: 'UI',
    zone: ['global'],
    defaults: ['Ctrl+,'],
    handler: () => showSettingsDialog(() => calendar.reloadData()),
  });

  calendar.registerAction('ui.refresh', {
    name: 'Refresh view', category: 'UI',
    zone: ['global'],
    defaults: ['r'],
    handler: () => calendar.reloadData(),
  });

  calendar.registerAction('ui.reset-popup-position', {
    name: 'Reset popup position', category: 'UI',
    description: 'Reset the currently open popup to its default centered position',
    zone: ['global'],
    defaults: ['Ctrl+Shift+r'],
    handler: () => {
      const overlay = document.getElementById('modal-overlay');
      if (overlay && !overlay.classList.contains('hidden')) {
        const modal = overlay.querySelector('.modal');
        if (modal) resetModalPosition(modal);
      }
    },
  });

  calendar.registerAction('calendar.create', {
    name: 'Create calendar', category: 'Calendar',
    zone: ['sidebar/calendarList'],
    defaults: [],
    handler: () => { ensureSidebarOpen(); bus.emit('calendar:add'); },
  });

  calendar.registerAction('calendar.focus-filter', {
    name: 'Focus calendar filter', category: 'Calendar',
    zone: ['sidebar'],
    defaults: [],
    handler: () => { ensureSidebarOpen(); bus.emit('calendar:focus-filter'); },
  });

  calendar.registerAction('calendar.toggle-focus', {
    name: 'Toggle focus calendar list/main', category: 'Calendar',
    zone: ['global'],
    defaults: [],
    handler: () => { ensureSidebarOpen(); bus.emit('calendar:toggle-focus'); },
  });

  calendar.registerAction('calendar.move-up', {
    name: 'Move selected calendar up', category: 'Calendar',
    zone: ['sidebar/calendarList'],
    defaults: ['Shift+ArrowUp', 'Shift+k'],
    handler: () => { ensureSidebarOpen(); bus.emit('calendar:move', { direction: -1 }); },
  });

  calendar.registerAction('calendar.move-down', {
    name: 'Move selected calendar down', category: 'Calendar',
    zone: ['sidebar/calendarList'],
    defaults: ['Shift+ArrowDown', 'Shift+j'],
    handler: () => { ensureSidebarOpen(); bus.emit('calendar:move', { direction: 1 }); },
  });

  calendar.registerAction('calendar.sort-alpha', {
    name: 'Sort calendars alphabetically', category: 'Calendar',
    zone: ['sidebar/calendarList'],
    defaults: [],
    handler: () => { bus.emit('calendar:sort-alpha'); },
  });
}
