/**
 * View callback factory.
 *
 * Extracts the viewCallbacks object from app.js so app.js stays focused
 * on initialization orchestration rather than event handling details.
 */

import { closeContextMenu } from '../components/context-menu.js';
import { showEventDialog } from '../components/event-dialog.js';
import { selectEvent } from './selection.js';
import { state } from '../state.js';

/**
 * @param {{ reloadAndRefresh: Function, renderView: Function }} deps
 * @returns {Object} viewCallbacks passed to view-manager renderView()
 */
export function createViewCallbacks({ reloadAndRefresh, renderView }) {
  return {
    onEventClick: (event, e) => {
      closeContextMenu();
      const baseEvent = event._isRecurrenceInstance
        ? state.get('events').find(ev => ev.id === event._recurrenceParentId) || event
        : event;
      if (e && (e.ctrlKey || e.metaKey)) {
        selectEvent(baseEvent.id, { addToMulti: true });
        return;
      }
      selectEvent(baseEvent.id);
      showEventDialog(baseEvent, {}, () => reloadAndRefresh());
    },

    onSlotClick: (day, minutes) => {
      closeContextMenu();
      selectEvent(null);
      const start = new Date(day);
      start.setHours(0, 0, 0, 0);
      start.setMinutes(minutes);
      const end = new Date(start.getTime() + 60 * 60000);
      showEventDialog(null, { start, end }, () => reloadAndRefresh());
    },

    onAllDayClick: (day) => {
      closeContextMenu();
      selectEvent(null);
      const start = new Date(day);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setHours(23, 59, 59, 999);
      showEventDialog(null, { start, end, all_day: true }, () => reloadAndRefresh());
    },

    onFreeScrollNavigate: () => renderView(),

    _reloadAndRefresh: reloadAndRefresh,
  };
}
