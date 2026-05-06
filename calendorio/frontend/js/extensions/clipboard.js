/**
 * clipboard extension
 *
 * Internal event clipboard with copy/cut/paste:
 *   Ctrl+C     — copy event details to clipboard
 *   Ctrl+X     — cut event details (copy + delete)
 *   Ctrl+V     — paste event at current day/time
 *   Ctrl+Shift+C — copy event calendar
 *   Ctrl+Shift+X — cut event calendar (copy + reset to default)
 *   Ctrl+Shift+V — paste calendar to event(s)
 *
 * Mouse shortcuts for calendar clipboard:
 *   Shift+right-click event       — copy calendar (source event highlighted green while Shift held)
 *   Shift+right-click empty space — clear calendar clipboard
 *   Shift+left-click event        — paste calendar
 *
 * CSS: injects styles for the clipboard source indicator.
 *
 * Context menu items:
 *   Event: "Copy event details", "Cut event details"
 *   Slot/Day: "Paste event details here" (when clipboard has data)
 *   Trash: "Copy event details"
 *
 * Hamburger menu: "Copy event details to clipboard"
 *
 * Setting: clipboard_in_undo_stack (boolean, default OFF)
 */

export const css_code = `
/* ── Clipboard source indicator (shown while Shift is held) ── */

.event-block.clipboard-source {
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.7), inset 0 0 0 3px rgba(16, 185, 129, 0.85);
}

.event-block.clipboard-source.selected {
  box-shadow: 0 0 0 4px rgba(74, 158, 255, 0.3), inset 0 0 0 1px rgba(0, 0, 0, 0.7), inset 0 0 0 3px rgba(16, 185, 129, 0.85);
}

.event-block.clipboard-source.selected-primary {
  box-shadow: 0 0 0 5px rgba(74, 158, 255, 0.5), inset 0 0 0 1px rgba(0, 0, 0, 0.7), inset 0 0 0 3px rgba(16, 185, 129, 0.85);
}
`;

import { el } from '../util/dom.js';
import { toLocalISO } from '../util/date.js';
import { resolveTime } from '../util/time-calc.js';
import { LOCAL_CALENDAR_ID } from '../consts.js';
import { pickAfterDelete } from '../util/after-delete.js';

export const dependencies = ['context_menu', 'undo'];

/**
 * Event fields copied/pasted with calendar clipboard operations.
 * To include a new field in copy/paste/cut-calendar: add it here.
 */
const CALENDAR_CLIPBOARD_FIELDS = ['calendar_id', 'color', 'font_color'];

function pickCalendarFields(event) {
  return Object.fromEntries(CALENDAR_CLIPBOARD_FIELDS.map(k => [k, event[k] ?? null]));
}

function calendarCutReset() {
  const reset = Object.fromEntries(CALENDAR_CLIPBOARD_FIELDS.map(k => [k, null]));
  reset.calendar_id = LOCAL_CALENDAR_ID;
  return reset;
}

// Module-level clipboards (persist across calls within this session)
let eventClipboard = null;    // stripped event snapshot
let calendarClipboard = null; // { calendar_id, color, font_color, ... } or null
let clipboardSourceEventId = null; // event ID of last calendar-copy source
let _updateIndicator = () => {};
function setEventClipboard(val) { eventClipboard = val; _updateIndicator(); }
function setCalendarClipboard(val) {
  calendarClipboard = val;
  if (!val) clipboardSourceEventId = null;
  _updateIndicator();
}

export function activate(calendar) {

  // ── Header indicator ──

  const indicator = el('button', {
    class: 'btn btn-icon clipboard-indicator',
    title: 'Clipboard (click to clear)',
    textContent: '\u{1F4CB}', // clipboard emoji
    style: { display: 'none', fontSize: '14px', opacity: '0.7' },
  });
  indicator.addEventListener('click', () => {
    setEventClipboard(null);
    setCalendarClipboard(null);
    clipboardSourceEventId = null;
    removeSourceHighlight();
    calendar.showToast('Clipboard cleared', { type: 'info', duration: 1500 });
  });
  calendar.addHeaderWidget({ element: indicator });

  _updateIndicator = updateIndicator;
  function updateIndicator() {
    if (eventClipboard || calendarClipboard) {
      const parts = [];
      if (eventClipboard) parts.push(eventClipboard.title || '(no title)');
      if (calendarClipboard) parts.push(`cal: ${getCalendarName(calendarClipboard.calendar_id)}`);
      indicator.title = `Clipboard: ${parts.join(', ')} (click to clear)`;
      indicator.style.display = '';
    } else {
      indicator.style.display = 'none';
    }
  }

  // ── Helpers ──

  function stripMeta({ id, created_at, updated_at, deleted_at, group_event_id, ...rest }) {
    return rest;
  }

  function getCalendarName(calendarId) {
    const calendars = calendar.getState('calendars') || [];
    const cal = calendars.find(c => c.id === calendarId);
    return cal?.name || cal?.path || calendarId;
  }

  // ── Clipboard source highlight ──

  let shiftHeld = false;

  function applySourceHighlight() {
    if (!clipboardSourceEventId) return;
    document.querySelectorAll(`.event-block[data-event-id="${clipboardSourceEventId}"]`).forEach(block => {
      block.classList.add('clipboard-source');
    });
  }

  function removeSourceHighlight() {
    document.querySelectorAll('.event-block.clipboard-source').forEach(block => {
      block.classList.remove('clipboard-source');
    });
  }

  function copyCalendarFromEvent(event) {
    removeSourceHighlight();
    setCalendarClipboard(pickCalendarFields(event));
    clipboardSourceEventId = event.id;
    if (shiftHeld) applySourceHighlight();
  }

  function computePasteStart(targetDay, preserveOriginalTime) {
    const start = new Date(targetDay);
    if (preserveOriginalTime && eventClipboard?.start) {
      const orig = new Date(eventClipboard.start);
      start.setHours(orig.getHours(), orig.getMinutes(), orig.getSeconds(), 0);
    } else {
      const now = new Date();
      const snap = calendar.getSettings('event_creation_snap_minutes');
      start.setHours(now.getHours(), Math.round(now.getMinutes() / snap) * snap, 0, 0);
    }
    return start;
  }

  function buildPastedEvent(clipData, pasteStart) {
    const resolved = resolveTime(clipData);
    const originalStart = resolved.start;
    const offsetMs = pasteStart.getTime() - originalStart.getTime();

    const pasted = { ...clipData };
    pasted.start = toLocalISO(pasteStart);
    if (pasted.end) {
      pasted.end = toLocalISO(new Date(new Date(pasted.end).getTime() + offsetMs));
    }
    pasted.recurrence = null; // paste creates a single instance
    return pasted;
  }

  async function doPaste(pasteStart) {
    if (!eventClipboard) {
      calendar.showToast('Nothing in clipboard', { type: 'info', duration: 2000 });
      return;
    }
    const pasted = buildPastedEvent(eventClipboard, pasteStart);
    const trackUndo = calendar.getSettings('clipboard_in_undo_stack');
    if (!trackUndo) calendar.emit('undo:pause');
    try {
      const newEvent = await calendar.addEvent(pasted);
      await calendar.reloadData();
      if (newEvent?.id) calendar.selectEvent(newEvent.id);
    } finally {
      if (!trackUndo) calendar.emit('undo:resume');
    }
    calendar.showToast('Pasted event', { type: 'success', duration: 2000 });
  }

  // ── Copy / Cut / Paste event details ──

  calendar.registerAction('event.copy', {
    name: 'Copy event details', category: 'Event Actions',
    description: 'Copy the selected event to the internal clipboard',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+c'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      setEventClipboard(stripMeta(event));
      calendar.showToast('Copied event details', { type: 'success', duration: 2000 });
    },
  });

  calendar.registerAction('event.cut', {
    name: 'Cut event details', category: 'Event Actions',
    description: 'Copy the selected event to clipboard and delete selected event(s)',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+x'],
    handler: async () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      setEventClipboard(stripMeta(event));
      const ids = [...calendar.getMultiSelectedIds()];
      const count = ids.length;
      const mode = calendar.getSettings('after_delete_select');
      const sorted = calendar.getVisibleEventsSorted();
      const idSet = new Set(ids);
      await calendar.forEachSelected(async (ev) => {
        await calendar.deleteEvent(ev.id);
      }, `Cut ${count} event(s)`);
      await calendar.reloadData();
      const pick = pickAfterDelete(sorted, idSet, event, mode);
      calendar.selectEvent(pick?.id || null, { recurrenceDate: pick?._recurrenceDate || null });
      calendar.showToast(`Cut ${count} event(s)`, { type: 'success', duration: 2000 });
    },
  });

  calendar.registerAction('event.paste', {
    name: 'Paste event here', category: 'Event Actions',
    description: 'Paste the clipboard event at the current day and time',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+v'],
    handler: () => {
      const currentDate = calendar.getState('currentDate');
      const pasteStart = computePasteStart(currentDate, true);
      doPaste(pasteStart);
    },
  });

  // ── Copy / Cut / Paste calendar ──

  calendar.registerAction('event.copy-calendar', {
    name: 'Copy event calendar', category: 'Event Actions',
    description: 'Copy the selected event\'s calendar assignment to clipboard',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+c'],
    handler: () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      copyCalendarFromEvent(event);
      calendar.showToast(`Copied calendar: ${getCalendarName(event.calendar_id)}`, { type: 'success', duration: 2000 });
    },
  });

  calendar.registerAction('event.cut-calendar', {
    name: 'Cut event calendar', category: 'Event Actions',
    description: 'Copy the event\'s calendar to clipboard and reset to default',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+x'],
    handler: async () => {
      const event = calendar.getSelectedEvent();
      if (!event) return;
      copyCalendarFromEvent(event);
      const ids = [...calendar.getMultiSelectedIds()];
      await calendar.forEachSelected(async (ev) => {
        await calendar.updateEvent(ev.id, calendarCutReset());
      }, `Cut calendar from ${ids.length} event(s)`);
      await calendar.reloadData();
      calendar.showToast(`Cut calendar from ${ids.length} event(s)`, { type: 'success', duration: 2000 });
    },
  });

  calendar.registerAction('event.paste-calendar', {
    name: 'Paste calendar to event', category: 'Event Actions',
    description: 'Apply the clipboard calendar to selected event(s)',
    zone: ['mainView', 'storageArea'],
    defaults: ['Ctrl+Shift+v'],
    handler: async () => {
      if (!calendarClipboard) {
        calendar.showToast('No calendar in clipboard', { type: 'info', duration: 2000 });
        return;
      }
      const ids = [...calendar.getMultiSelectedIds()];
      if (ids.length === 0) return;
      await calendar.forEachSelected(async (ev) => {
        await calendar.updateEvent(ev.id, calendarClipboard);
      }, `Paste calendar to ${ids.length} event(s)`);
      await calendar.reloadData();
      calendar.showToast(`Pasted calendar to ${ids.length} event(s)`, { type: 'success', duration: 2000 });
    },
  });

  // ── Shift+click / Shift+right-click for calendar clipboard ──

  const container = document.getElementById('calendar-container');
  if (container) {
    // Shift+right-click: copy calendar
    container.addEventListener('contextmenu', (e) => {
      if (!e.shiftKey) return;
      const block = e.target.closest('.event-block');
      if (!block) {
        if (calendarClipboard) {
          e.preventDefault();
          e.stopPropagation();
          setCalendarClipboard(null);
          removeSourceHighlight();
          calendar.showToast('Calendar clipboard cleared', { type: 'info', duration: 1500 });
        }
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const eventId = block.dataset.eventId;
      const events = calendar.getState('events');
      const event = events.find(ev => ev.id === eventId);
      if (!event) return;
      copyCalendarFromEvent(event);
      calendar.showToast(`Copied calendar: ${getCalendarName(event.calendar_id)}`, { type: 'success', duration: 2000 });
    }, true); // capture phase

    // Shift+left-click: paste calendar
    container.addEventListener('click', (e) => {
      if (!e.shiftKey) return;
      if (e.ctrlKey || e.metaKey) return; // don't interfere with Ctrl+click multi-select
      const block = e.target.closest('.event-block');
      if (!block) return;
      if (!calendarClipboard) return; // no calendar to paste — fall through to normal click
      e.preventDefault();
      e.stopPropagation();
      const eventId = block.dataset.eventId;
      calendar.updateEvent(eventId, calendarClipboard).then(async () => {
        await calendar.reloadData();
        calendar.showToast(`Pasted calendar: ${getCalendarName(calendarClipboard.calendar_id)}`, { type: 'success', duration: 2000 });
      });
    }, true); // capture phase
  }

  // ── Shift-key tracking for clipboard source highlight ──

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Shift' && !shiftHeld) {
      shiftHeld = true;
      if (clipboardSourceEventId) applySourceHighlight();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') {
      shiftHeld = false;
      removeSourceHighlight();
    }
  });

  window.addEventListener('blur', () => {
    if (shiftHeld) {
      shiftHeld = false;
      removeSourceHighlight();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && shiftHeld) {
      shiftHeld = false;
      removeSourceHighlight();
    }
  });

  calendar.on('view:rendered', () => {
    if (shiftHeld && clipboardSourceEventId) applySourceHighlight();
  });

  // ── Context menu items ──

  calendar.on('contextMenu:opening', ({ context, event, slotInfo, day, items }) => {
    if (context === 'event') {
      const multiSelectedIds = calendar.getMultiSelectedIds();
      if (multiSelectedIds.size >= 2) {
        const count = multiSelectedIds.size;
        items.push({
          label: 'Copy event details',
          action: () => {
            const primary = calendar.getSelectedEvent();
            if (!primary) return;
            setEventClipboard(stripMeta(primary));
            calendar.showToast('Copied event details', { type: 'success', duration: 2000 });
          },
        });
        items.push({
          label: `Cut ${count} events`,
          action: async () => {
            const primary = calendar.getSelectedEvent();
            if (primary) setEventClipboard(stripMeta(primary));
            await calendar.forEachSelected(async (ev) => {
              await calendar.deleteEvent(ev.id);
            }, `Cut ${count} events`);
            calendar.selectEvent(null);
            await calendar.reloadData();
            calendar.showToast(`Cut ${count} event(s)`, { type: 'success', duration: 2000 });
          },
        });
      } else {
        items.push({
          label: 'Copy event details',
          action: () => {
            setEventClipboard(stripMeta(event));
            calendar.showToast('Copied event details', { type: 'success', duration: 2000 });
          },
        });
        items.push({
          label: 'Cut event details',
          action: async () => {
            setEventClipboard(stripMeta(event));
            await calendar.deleteEvent(event.id);
            calendar.selectEvent(null);
            await calendar.reloadData();
            calendar.showToast('Cut event details', { type: 'success', duration: 2000 });
          },
        });
      }
    }

    if (context === 'slot' && eventClipboard) {
      const pasteStart = slotInfo?.start || computePasteStart(new Date());
      items.push({
        label: 'Paste event details here',
        action: () => doPaste(new Date(pasteStart)),
      });
    }

    if (context === 'day' && eventClipboard) {
      items.push({
        label: 'Paste event details here',
        action: () => doPaste(computePasteStart(day, true)),
      });
    }

    if (context === 'trash') {
      items.push({
        label: 'Copy event details',
        action: () => {
          setEventClipboard(stripMeta(event));
          calendar.showToast('Copied event details', { type: 'success', duration: 2000 });
        },
      });
    }
  });

  // ── Hamburger menu ──

  calendar.on('eventDialog:hamburger', ({ event, items }) => {
    items.push({
      label: 'Copy event details to clipboard',
      action: () => {
        setEventClipboard(stripMeta(event));
        calendar.showToast('Copied event details', { type: 'success', duration: 2000 });
      },
    });
  });
}
