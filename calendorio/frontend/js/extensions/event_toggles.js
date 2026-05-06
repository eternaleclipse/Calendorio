/**
 * event_toggles extension
 *
 * Keyboard shortcuts to toggle event properties:
 *   Alt+B — toggle break
 *   Alt+A — toggle all-day
 *
 * Also works inside the event edit dialog (via capture-phase keydown),
 * toggling the corresponding checkbox.
 */

import { eventToCombo } from '../keyboard.js';

const TOGGLE_DEFS = [
  { actionId: 'event.toggle-break',  checkboxId: 'evt-break' },
  { actionId: 'event.toggle-allday', checkboxId: 'evt-allday' },
];

export function activate(calendar) {
  calendar.registerAction('event.toggle-break', {
    name: 'Toggle break event', category: 'Event Toggles',
    zone: ['mainView', 'storageArea'],
    defaults: ['Alt+b'],
    handler: async () => {
      const primary = calendar.getSelectedEvent();
      if (!primary) return;
      const newValue = !primary.is_break;
      await calendar.forEachSelected(async (event) => {
        await calendar.updateEvent(event.id, { is_break: newValue });
      }, 'Toggle break');
      await calendar.reloadData();
    },
  });

  calendar.registerAction('event.toggle-allday', {
    name: 'Toggle all-day event', category: 'Event Toggles',
    zone: ['mainView', 'storageArea'],
    defaults: ['Alt+a'],
    handler: async () => {
      const primary = calendar.getSelectedEvent();
      if (!primary) return;
      const newValue = !primary.all_day;
      await calendar.forEachSelected(async (event) => {
        await calendar.updateEvent(event.id, { all_day: newValue });
      }, 'Toggle all-day');
      await calendar.reloadData();
    },
  });

  // Handle toggles inside the event edit dialog
  // (modal overlay blocks keyboard.js, so we use a capture-phase listener)
  let dialogKeyHandler = null;

  calendar.on('eventDialog:opened', ({ modal }) => {
    dialogKeyHandler = (e) => {
      const combo = eventToCombo(e);
      if (!combo) return;
      for (const { actionId, checkboxId } of TOGGLE_DEFS) {
        if (calendar.getShortcuts(actionId).includes(combo)) {
          const cb = modal.querySelector(`#${checkboxId}`);
          if (cb) {
            e.preventDefault();
            e.stopPropagation();
            cb.checked = !cb.checked;
            cb.dispatchEvent(new Event('change'));
          }
          return;
        }
      }
    };
    document.addEventListener('keydown', dialogKeyHandler, true);
  });

  calendar.on('popup:closed', () => {
    if (dialogKeyHandler) {
      document.removeEventListener('keydown', dialogKeyHandler, true);
      dialogKeyHandler = null;
    }
  });
}
