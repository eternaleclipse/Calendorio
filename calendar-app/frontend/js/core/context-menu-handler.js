/**
 * Context menu handler.
 *
 * Builds and shows context menus for right-click on events and time slots.
 * Extensions can add items via bus.on('contextMenu:opening').
 */

import { state } from '../state.js';
import { storage } from '../storage.js';
import { bus } from '../util/event-bus.js';
import { showContextMenu, closeContextMenu } from '../components/context-menu.js';
import { showEventDialog } from '../components/event-dialog.js';
import { selectEvent, getMultiSelectedIds } from './selection.js';

let reloadAndRefresh = null;

// Extra items registered by extensions, keyed by context
const extraItems = { event: [], slot: [], day: [], week: [] };

export function addContextMenuItem(context, item) {
  if (extraItems[context]) {
    extraItems[context].push(item);
  }
}

export function initContextMenu(container, reloadFn) {
  reloadAndRefresh = reloadFn;

  container.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    closeContextMenu();

    // Synthetic events (from keyboard Menu key) have isTrusted === false
    const fromKeyboard = !e.isTrusted;

    const block = e.target.closest('.event-block');
    if (block) {
      handleEventContextMenu(e, block, fromKeyboard);
      return;
    }

    // Day header (time-grid views) or month day cell
    const dayHeader = e.target.closest('.day-header[data-date]');
    const monthDayCell = e.target.closest('.month-day-cell[data-date]');
    const allDayCell = e.target.closest('.all-day-cell[data-date]');
    if (dayHeader || monthDayCell || allDayCell) {
      const dateISO = (dayHeader || monthDayCell || allDayCell).dataset.date;
      handleDayContextMenu(e, new Date(dateISO));
      return;
    }

    // Month week row background
    const weekRow = e.target.closest('.month-week-row[data-week-start]');
    if (weekRow) {
      handleWeekContextMenu(e, new Date(weekRow.dataset.weekStart));
      return;
    }

    handleSlotContextMenu(e);
  });
}

function handleEventContextMenu(e, block, fromKeyboard = false) {
  const eventId = block.dataset.eventId;
  const recurrenceDate = block.dataset.recurrenceDate || null;
  const recurrenceIndex = recurrenceDate ? (parseInt(block.dataset.recurrenceIndex) || 1) : null;
  const events = state.get('events');
  const event = events.find(ev => ev.id === eventId);
  if (!event) return;

  selectEvent(event.id, { recurrenceDate });
  const multiSelectedIds = getMultiSelectedIds();

  const menuItems = [
    { label: 'Edit', action: () => showEventDialog(event, {}, () => reloadAndRefresh()) },
    { label: 'Duplicate', action: async () => {
      const suffix = state.get('settings')?.duplicate_suffix_copy !== false ? ' (copy)' : '';
      const { id, created_at, updated_at, deleted_at, ...rest } = event;
      try {
        const dup = await storage.addEvent({ ...rest, title: event.title + suffix });
        await reloadAndRefresh();
        selectEvent(dup.id);
      } catch (err) { console.error('Duplicate failed:', err); }
    }},
  ];

  appendGroupingItems(menuItems, event, multiSelectedIds);
  appendExtensionItems(menuItems, 'event', { event, recurrenceDate, recurrenceIndex });

  menuItems.push('separator');
  menuItems.push({ label: 'Delete', danger: true, action: async () => {
    try {
      await storage.deleteEvent(event.id);
      selectEvent(null);
      await reloadAndRefresh();
    } catch (err) { console.error('Delete failed:', err); }
  }});

  showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean), { fromKeyboard });
}

function appendGroupingItems(menuItems, event, multiSelectedIds) {
  if (multiSelectedIds.size >= 2) {
    menuItems.push('separator');
    menuItems.push({ label: `Group ${multiSelectedIds.size} events`, action: async () => {
      const ids = [...multiSelectedIds];
      const groupEventId = crypto.randomUUID();
      try {
        for (const id of ids) {
          await storage.updateEvent(id, { group_event_id: groupEventId });
        }
        await reloadAndRefresh();
      } catch (err) { console.error('Group failed:', err); }
    }});
  }
  if (event.group_event_id) {
    if (menuItems[menuItems.length - 1] !== 'separator') menuItems.push('separator');
    menuItems.push({ label: 'Ungroup', action: async () => {
      const allEvents = state.get('events');
      const selectedEvents = allEvents.filter(e => multiSelectedIds.has(e.id));
      const groupIds = new Set(selectedEvents.map(e => e.group_event_id).filter(Boolean));
      try {
        for (const ev of allEvents) {
          if (ev.group_event_id && groupIds.has(ev.group_event_id)) {
            await storage.updateEvent(ev.id, { group_event_id: null });
          }
        }
        await reloadAndRefresh();
      } catch (err) { console.error('Ungroup failed:', err); }
    }});
  }
}

function appendExtensionItems(menuItems, context, data) {
  const extensionItems = [];
  bus.emit('contextMenu:opening', { context, ...data, items: extensionItems });
  if (extensionItems.length > 0) {
    menuItems.push('separator');
    menuItems.push(...extensionItems);
  }
  for (const item of extraItems[context] || []) {
    menuItems.push(typeof item === 'function' ? item(data) : item);
  }
}

function handleSlotContextMenu(e) {
  const column = e.target.closest('.day-column');
  const allDayCell = e.target.closest('.all-day-cell');

  if (allDayCell) {
    const menuItems = [
      { label: 'New all-day event', action: () => {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setHours(23, 59, 59, 999);
        showEventDialog(null, { start, end, all_day: true }, () => reloadAndRefresh());
      }},
    ];
    appendSlotExtensionItems(menuItems, null);
    showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
  } else if (column) {
    const rect = column.getBoundingClientRect();
    const y = e.clientY - rect.top + column.parentElement.scrollTop;
    const pxPerMin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--px-per-minute'));
    const minutes = Math.round(Math.floor(y / pxPerMin) / 15) * 15;
    const dayISO = column.dataset.date;
    const day = dayISO ? new Date(dayISO) : new Date();

    const start = new Date(day);
    start.setHours(0, 0, 0, 0);
    start.setMinutes(minutes);
    const end = new Date(start.getTime() + 60 * 60000);

    const menuItems = [
      { label: 'New event here', action: () => {
        showEventDialog(null, { start, end }, () => reloadAndRefresh());
      }},
      { label: 'New all-day event', action: () => {
        const adStart = new Date(day);
        adStart.setHours(0, 0, 0, 0);
        const adEnd = new Date(adStart);
        adEnd.setHours(23, 59, 59, 999);
        showEventDialog(null, { start: adStart, end: adEnd, all_day: true }, () => reloadAndRefresh());
      }},
    ];
    appendSlotExtensionItems(menuItems, { day, start, end });
    showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
  }
}

function handleDayContextMenu(e, day) {
  const menuItems = [];
  const extensionItems = [];
  bus.emit('contextMenu:opening', { context: 'day', day, items: extensionItems });
  menuItems.push(...extensionItems);
  for (const item of extraItems.day) {
    menuItems.push(typeof item === 'function' ? item(day) : item);
  }
  if (menuItems.length > 0) {
    showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
  }
}

function handleWeekContextMenu(e, weekStart) {
  const menuItems = [];
  const extensionItems = [];
  bus.emit('contextMenu:opening', { context: 'week', weekStart, items: extensionItems });
  menuItems.push(...extensionItems);
  for (const item of extraItems.week) {
    menuItems.push(typeof item === 'function' ? item(weekStart) : item);
  }
  if (menuItems.length > 0) {
    showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
  }
}

function appendSlotExtensionItems(menuItems, slotInfo) {
  const extensionItems = [];
  bus.emit('contextMenu:opening', { context: 'slot', slotInfo, items: extensionItems });
  if (extensionItems.length > 0) {
    menuItems.push('separator');
    menuItems.push(...extensionItems);
  }
  for (const item of extraItems.slot) {
    menuItems.push(typeof item === 'function' ? item(slotInfo) : item);
  }
}
