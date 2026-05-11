/**
 * context_menu extension
 *
 * Handles right-click menus for the calendar:
 *   - Event blocks: Edit, Group/Ungroup, Duplicate, Copy to/Move to, Delete
 *   - Day headers: delegates to contextMenu:opening (day context)
 *   - Week rows: delegates to contextMenu:opening (week context)
 *   - Time slots: New event here, New all-day event
 *
 * Emits contextMenu:buildCopyMove on the bus so extensions can contribute
 * copy/move destinations (date targets, storage tab targets).
 *
 * Emits contextMenu:opening on the bus so other extensions
 * (templates, recurring_split, clipboard, etc.) can inject their own items.
 */

import { pickAfterDelete } from '../../util/after-delete.js';

export function activate(calendar) {
  const container = document.getElementById('calendar-container');
  if (!container) return;

  // Keyboard shortcut: open context menu for the selected event (Menu key)
  calendar.registerAction('event.context-menu', {
    name: 'Open event context menu', category: 'Event Actions',
    description: 'Open the right-click menu for the focused event',
    zone: ['mainView'],
    defaults: ['ContextMenu'],
    handler: () => {
      const selectedId = calendar.getState('selectedEventId');
      if (!selectedId) return;
      const block = document.querySelector(`.event-block[data-event-id="${selectedId}"]`);
      if (!block) return;
      const rect = block.getBoundingClientRect();
      block.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
      }));
    },
  });

  function onContextMenu(e) {
    e.preventDefault();
    calendar.closeContextMenu();

    const fromKeyboard = !e.isTrusted;

    const block = e.target.closest('.event-block');
    if (block) {
      handleEventContextMenu(e, block, fromKeyboard);
      return;
    }

    const dayHeader = e.target.closest('.day-header[data-date]');
    const monthDayCell = e.target.closest('.month-day-cell[data-date]');
    const allDayCell = e.target.closest('.all-day-cell[data-date]');
    if (dayHeader || monthDayCell || allDayCell) {
      const dateISO = (dayHeader || monthDayCell || allDayCell).dataset.date;
      handleDayContextMenu(e, new Date(dateISO));
      return;
    }

    const weekRow = e.target.closest('.month-week-row[data-week-start]');
    if (weekRow) {
      handleWeekContextMenu(e, new Date(weekRow.dataset.weekStart));
      return;
    }

    handleSlotContextMenu(e);
  }

  container.addEventListener('contextmenu', onContextMenu);

  // Also handle right-clicks in the right panel (storage area)
  const rightPanel = document.getElementById('right-panel');
  if (rightPanel) rightPanel.addEventListener('contextmenu', onContextMenu);

  // ── Copy/Move sub-menu assembly ────────────────────────────────────

  function buildCopyMoveSubMenus(context, data) {
    const payload = {
      context,
      event: data.event || null,
      day: data.day || null,
      multiSelectedIds: data.multiSelectedIds || new Set(),
      dateTargets: { copy: [], move: [] },
      storageTargets: { copy: [], move: [] },
    };
    calendar.emit('contextMenu:buildCopyMove', payload);

    const results = [];
    const hasDates = payload.dateTargets.copy.length > 0 || payload.dateTargets.move.length > 0;
    const hasStorage = payload.storageTargets.copy.length > 0 || payload.storageTargets.move.length > 0;

    const copyChildren = [
      ...payload.dateTargets.copy,
      ...(hasDates && hasStorage ? ['separator'] : []),
      ...payload.storageTargets.copy,
    ];
    const moveChildren = [
      ...payload.dateTargets.move,
      ...(hasDates && hasStorage ? ['separator'] : []),
      ...payload.storageTargets.move,
    ];

    const isMulti = (data.multiSelectedIds?.size || 0) >= 2;
    const count = data.multiSelectedIds?.size || 0;

    if (copyChildren.length > 0) {
      results.push({ label: isMulti ? `Copy ${count} to\u2026` : 'Copy to\u2026', children: copyChildren });
    }
    if (moveChildren.length > 0) {
      results.push({ label: isMulti ? `Move ${count} to\u2026` : 'Move to\u2026', children: moveChildren });
    }
    return results;
  }

  // ── Event context menu ─────────────────────────────────────────────

  function handleEventContextMenu(e, block, fromKeyboard = false) {
    const eventId = block.dataset.eventId;
    const recurrenceDate = block.dataset.recurrenceDate || null;
    const recurrenceIndex = recurrenceDate ? (parseInt(block.dataset.recurrenceIndex) || 1) : null;
    const events = calendar.getState('events');
    const event = events.find(ev => ev.id === eventId);
    if (!event) return;

    // Preserve multi-selection when right-clicking inside it
    const currentMulti = calendar.getMultiSelectedIds();
    if (currentMulti.size > 1 && currentMulti.has(event.id)) {
      calendar.selectEvent(event.id, { preserveMulti: true, recurrenceDate });
    } else {
      calendar.selectEvent(event.id, { recurrenceDate });
    }
    const multiSelectedIds = calendar.getMultiSelectedIds();

    const isMulti = multiSelectedIds.size >= 2;
    const menuItems = [];

    if (isMulti) {
      const count = multiSelectedIds.size;

      // ── Multi-selection menu ──
      menuItems.push({ label: `Mass Edit (${count})`, action: () => {
        calendar.fireAction('event.mass-edit');
      }});

      appendGroupingItems(menuItems, event, multiSelectedIds);

      menuItems.push('separator');

      menuItems.push({ label: `Duplicate All (${count})`, action: async () => {
        const suffix = calendar.getSettings('duplicate_suffix_copy') !== false ? ` ${calendar.getSettings('duplicate_suffix_text')}` : '';
        await calendar.forEachSelected(async (event) => {
          const { id, created_at, updated_at, deleted_at, ...rest } = event;
          await calendar.addEvent({ ...rest, title: (event.title || '') + suffix });
        }, `Duplicate ${count} events`);
        await calendar.reloadData();
      }});

      const copyMove = buildCopyMoveSubMenus('event', { event, multiSelectedIds });
      if (copyMove.length > 0) menuItems.push(...copyMove);

      appendExtensionItems(menuItems, 'event', { event, recurrenceDate, recurrenceIndex });

      menuItems.push('separator');

      menuItems.push({ label: `Delete All (${count})`, danger: true, action: async () => {
        if (calendar.getSettings('confirm_delete')) {
          if (!confirm(`Delete ${count} events?`)) return;
        }
        const mode = calendar.getSettings('after_delete_select');
        const sorted = calendar.getVisibleEventsSorted();
        const primary = calendar.getSelectedEvent();
        const ids = new Set([...multiSelectedIds]);
        await calendar.forEachSelected(async (event) => {
          await calendar.deleteEvent(event.id);
        }, `Delete ${count} events`);
        const pick = pickAfterDelete(sorted, ids, primary, mode);
        calendar.selectEvent(pick?.id || null, { recurrenceDate: pick?._recurrenceDate || null });
        await calendar.reloadData();
      }});
    } else {
      // ── Single event menu ──
      menuItems.push({ label: 'Edit', action: () => calendar.showEventDialog(event, {}, () => calendar.reloadData()) });

      appendGroupingItems(menuItems, event, multiSelectedIds);

      menuItems.push('separator');

      menuItems.push({ label: 'Duplicate', action: async () => {
        const suffix = calendar.getSettings('duplicate_suffix_copy') !== false ? ` ${calendar.getSettings('duplicate_suffix_text')}` : '';
        const { id, created_at, updated_at, deleted_at, ...rest } = event;
        try {
          const dup = await calendar.addEvent({ ...rest, title: event.title + suffix });
          await calendar.reloadData();
          calendar.selectEvent(dup.id);
        } catch (err) { calendar.showErrorToast('Failed to duplicate event', err); }
      }});

      const copyMove = buildCopyMoveSubMenus('event', { event, multiSelectedIds });
      if (copyMove.length > 0) menuItems.push(...copyMove);

      appendExtensionItems(menuItems, 'event', { event, recurrenceDate, recurrenceIndex });

      menuItems.push('separator');

      menuItems.push({ label: 'Delete', danger: true, action: async () => {
        try {
          const mode = calendar.getSettings('after_delete_select');
          const sorted = calendar.getVisibleEventsSorted();
          const idSet = new Set([event.id]);
          await calendar.deleteEvent(event.id);
          await calendar.reloadData();
          const pick = pickAfterDelete(sorted, idSet, event, mode);
          calendar.selectEvent(pick?.id || null, { recurrenceDate: pick?._recurrenceDate || null });
        } catch (err) { calendar.showErrorToast('Failed to delete event', err); }
      }});
    }

    calendar.showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean), { fromKeyboard });
  }

  function appendGroupingItems(menuItems, event, multiSelectedIds) {
    if (multiSelectedIds.size >= 2) {
      menuItems.push('separator');
      menuItems.push({ label: `Group ${multiSelectedIds.size} events`, action: async () => {
        const ids = [...multiSelectedIds];
        const groupEventId = crypto.randomUUID();
        try {
          for (const id of ids) {
            await calendar.updateEvent(id, { group_event_id: groupEventId });
          }
          await calendar.reloadData();
        } catch (err) { calendar.showErrorToast('Failed to group events', err); }
      }});
    }
    if (event.group_event_id) {
      if (menuItems[menuItems.length - 1] !== 'separator') menuItems.push('separator');
      menuItems.push({ label: 'Ungroup', action: async () => {
        const allEvents = calendar.getState('events');
        const selectedEvents = allEvents.filter(e => multiSelectedIds.has(e.id));
        const groupIds = new Set(selectedEvents.map(e => e.group_event_id).filter(Boolean));
        try {
          for (const ev of allEvents) {
            if (ev.group_event_id && groupIds.has(ev.group_event_id)) {
              await calendar.updateEvent(ev.id, { group_event_id: null });
            }
          }
          await calendar.reloadData();
        } catch (err) { calendar.showErrorToast('Failed to ungroup events', err); }
      }});
    }
  }

  function appendExtensionItems(menuItems, context, data) {
    const extensionItems = [];
    calendar.emit('contextMenu:opening', { context, ...data, items: extensionItems });
    if (extensionItems.length > 0) {
      menuItems.push('separator');
      menuItems.push(...extensionItems);
    }
  }

  // ── Day context menu ───────────────────────────────────────────────

  function handleDayContextMenu(e, day) {
    const menuItems = [];

    const copyMove = buildCopyMoveSubMenus('day', { day });
    if (copyMove.length > 0) menuItems.push(...copyMove);

    calendar.emit('contextMenu:opening', { context: 'day', day, items: menuItems });
    if (menuItems.length > 0) {
      calendar.showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
    }
  }

  // ── Week context menu ──────────────────────────────────────────────

  function handleWeekContextMenu(e, weekStart) {
    const menuItems = [];
    calendar.emit('contextMenu:opening', { context: 'week', weekStart, items: menuItems });
    if (menuItems.length > 0) {
      calendar.showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
    }
  }

  // ── Slot context menu ──────────────────────────────────────────────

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
          calendar.showEventDialog(null, { start, end, all_day: true }, () => calendar.reloadData());
        }},
      ];
      appendSlotExtensionItems(menuItems, null);
      calendar.showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
    } else if (column) {
      const rect = column.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const pxPerMin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--px-per-minute'));
      const snap = calendar.getSettings('event_creation_snap_minutes');
      const minutes = Math.round(Math.floor(y / pxPerMin) / snap) * snap;
      const dayISO = column.dataset.date;
      const day = dayISO ? new Date(dayISO) : new Date();

      const start = new Date(day);
      start.setHours(0, 0, 0, 0);
      start.setMinutes(minutes);

      // Detect storage column by data attribute
      const storageDay = column.dataset.storageDay;
      const storageExtra = storageDay != null
        ? { extra_data: { storage: true, storage_day: parseInt(storageDay) || 0 } }
        : {};

      const menuItems = [
        { label: 'New event here', action: () => {
          calendar.showEventDialog(null, { start, ...storageExtra }, () => calendar.reloadData());
        }},
        { label: 'New all-day event', action: () => {
          const adStart = new Date(day);
          adStart.setHours(0, 0, 0, 0);
          const adEnd = new Date(adStart);
          adEnd.setHours(23, 59, 59, 999);
          calendar.showEventDialog(null, { start: adStart, end: adEnd, all_day: true, ...storageExtra }, () => calendar.reloadData());
        }},
      ];
      appendSlotExtensionItems(menuItems, { day, start });
      calendar.showContextMenu(e.clientX, e.clientY, menuItems.filter(Boolean));
    }
  }

  function appendSlotExtensionItems(menuItems, slotInfo) {
    const extensionItems = [];
    calendar.emit('contextMenu:opening', { context: 'slot', slotInfo, items: extensionItems });
    if (extensionItems.length > 0) {
      menuItems.push('separator');
      menuItems.push(...extensionItems);
    }
  }
}
