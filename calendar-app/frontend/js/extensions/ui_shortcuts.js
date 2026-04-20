/**
 * ui_shortcuts extension
 *
 * Keyboard shortcuts for UI operations:
 * toggle sidebar, open settings/shortcuts/trash dialogs,
 * refresh view, reset popup position.
 */

import { showShortcutsDialog } from '../components/shortcuts-dialog.js';
import { showSettingsDialog } from '../components/settings-dialog.js';
import { showTrashDialog } from '../components/trash-panel.js';
import { resetModalPosition } from '../util/dom.js';

export function activate(calendar) {
  let shortcutsDialogOpen = false;

  calendar.registerAction('ui.toggle-sidebar', {
    name: 'Toggle sidebar', category: 'UI',
    defaults: ['b'],
    handler: () => {
      const sidebar = document.getElementById('calendar-panel');
      if (window.innerWidth <= 768) {
        sidebar.classList.toggle('open');
      } else {
        sidebar.classList.toggle('collapsed');
      }
    },
  });

  calendar.registerAction('ui.shortcuts', {
    name: 'Keyboard shortcuts', category: 'UI',
    description: 'Open the shortcut customization dialog',
    defaults: ['Shift+?', 'Ctrl+/'],
    handler: () => {
      if (shortcutsDialogOpen) return;
      shortcutsDialogOpen = true;
      showShortcutsDialog(() => { shortcutsDialogOpen = false; });
    },
  });

  calendar.registerAction('ui.settings', {
    name: 'Settings', category: 'UI',
    defaults: ['Ctrl+,'],
    handler: () => showSettingsDialog(() => calendar.reloadData()),
  });

  calendar.registerAction('ui.trash', {
    name: 'Open trash', category: 'UI',
    defaults: [],
    handler: () => showTrashDialog(() => calendar.reloadData()),
  });

  calendar.registerAction('ui.refresh', {
    name: 'Refresh view', category: 'UI',
    defaults: ['r'],
    handler: () => calendar.reloadData(),
  });

  calendar.registerAction('ui.reset-popup-position', {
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
}
