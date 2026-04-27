/**
 * storage_area extension
 *
 * A persistent "parking lot" for events — a day-column on the right side of
 * the app that is not bound to any date. Events keep their real date+time
 * in storage; only the visual rendering normalizes them to a reference date.
 *
 * Events are flagged with extra_data.storage = true and extra_data.storage_day.
 * They live in the regular events array so all existing interactions (undo,
 * quick edit, drag, resize, selection) work automatically.
 */

import { el, clearChildren } from '../util/dom.js';
import { resolveTime } from '../util/time-calc.js';
import { minutesSinceMidnight, toLocalISO } from '../util/date.js';
import { createDayColumn } from '../components/day-column.js';

export const dependencies = ['undo'];

export function activate(calendar) {

  // ── Settings ─────────────────────────────────────────────────────────────

  calendar.registerSettings('Storage Area', [
    { key: 'panel_width', label: 'Panel width (px)', type: 'number', min: 120, max: 600, default: 280, suffix: 'px' },
    { key: 'remember_open', label: 'Remember open/closed across restarts', type: 'checkbox', default: true },
  ]);

  function applyWidth() {
    const w = calendar.getExtensionSetting('panel_width', 280);
    document.documentElement.style.setProperty('--right-panel-width', w + 'px');
  }
  applyWidth();
  calendar.subscribe('settings', applyWidth);

  // Restore open/closed state from last session
  if (calendar.getExtensionSetting('remember_open', true) &&
      calendar.getExtensionSetting('panel_open', false)) {
    calendar.showRightPanel();
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  function getStorageEvents(storageDay = 0) {
    return (calendar.getState('events') || [])
      .filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === storageDay);
  }

  function stripStorageFlags(extraData) {
    const { storage, storage_day, ...rest } = extraData || {};
    // Explicit undefined so updateEvent's extra_data deep-merge clears the keys
    // (undefined values are dropped by JSON.stringify on save)
    return { ...rest, storage: undefined, storage_day: undefined };
  }

  // ── Data operations ─────────────────────────────────────────────────────

  async function moveToStorage(eventId) {
    const event = (calendar.getState('events') || []).find(e => e.id === eventId);
    if (!event || event.extra_data?.storage) return;
    const existing = event.extra_data ?? {};
    await calendar.updateEvent(eventId, {
      extra_data: { ...existing, storage: true, storage_day: 0 },
    });
  }

  async function moveToStorageAtTime(eventId, deltaMinutes) {
    const event = (calendar.getState('events') || []).find(e => e.id === eventId);
    if (!event) return;
    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start) + deltaMinutes;
    const clampedStart = Math.max(0, Math.min(startMin, 24 * 60));
    const dur = resolved.duration_minutes;

    const newStart = new Date(resolved.start);
    newStart.setHours(0, 0, 0, 0);
    newStart.setMinutes(clampedStart);
    const newEnd = new Date(newStart.getTime() + dur * 60000);

    const existing = event.extra_data ?? {};
    await calendar.updateEvent(eventId, {
      start: toLocalISO(newStart),
      end: toLocalISO(newEnd),
      duration_minutes: dur,
      extra_data: { ...existing, storage: true, storage_day: 0 },
    });
  }

  async function restoreFromStorage(eventId) {
    const event = (calendar.getState('events') || []).find(e => e.id === eventId);
    if (!event || !event.extra_data?.storage) return;
    await calendar.updateEvent(eventId, {
      extra_data: stripStorageFlags(event.extra_data),
    });
  }

  async function moveFromStorageToDay(eventId, targetDay, deltaMinutes) {
    const event = (calendar.getState('events') || []).find(e => e.id === eventId);
    if (!event || !event.extra_data?.storage) return;
    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start) + (deltaMinutes || 0);
    const clampedStart = Math.max(0, Math.min(startMin, 24 * 60));
    const dur = resolved.duration_minutes;

    const newStart = new Date(targetDay);
    newStart.setHours(0, 0, 0, 0);
    newStart.setMinutes(clampedStart);
    const newEnd = new Date(newStart.getTime() + dur * 60000);

    await calendar.updateEvent(eventId, {
      start: toLocalISO(newStart),
      end: toLocalISO(newEnd),
      duration_minutes: dur,
      extra_data: stripStorageFlags(event.extra_data),
    });
  }

  async function clearStorage() {
    const storageEvents = getStorageEvents();
    if (storageEvents.length === 0) {
      calendar.showToast('Storage is empty', { type: 'info', duration: 2000 });
      return;
    }
    if (!confirm(`Delete all ${storageEvents.length} storage event(s)?`)) return;

    calendar.beginUndoGroup(`Clear storage (${storageEvents.length} events)`);
    for (const event of storageEvents) {
      await calendar.deleteEvent(event.id);
    }
    calendar.endUndoGroup();
    calendar.reloadData();
  }

  // ── Events provider for the storage day column ──────────────────────────

  function makeStorageEventsProvider(storageDay, referenceDate) {
    return () => {
      const events = getStorageEvents(storageDay);
      const timedEvents = [];
      const allDayEvents = [];

      for (const event of events) {
        if (event.all_day) {
          allDayEvents.push(event);
          continue;
        }
        const resolved = resolveTime(event);
        const startMin = minutesSinceMidnight(resolved.start);
        const endMin = minutesSinceMidnight(resolved.end);

        // Remap to referenceDate preserving time-of-day (for rendering only)
        const newStart = new Date(referenceDate);
        newStart.setHours(0, 0, 0, 0);
        newStart.setMinutes(startMin);
        const newEnd = new Date(referenceDate);
        newEnd.setHours(0, 0, 0, 0);
        newEnd.setMinutes(endMin);

        timedEvents.push({ ...event, start: newStart, end: newEnd });
      }

      return { timedEvents, allDayEvents };
    };
  }

  // ── UI ──────────────────────────────────────────────────────────────────

  const wrapper = el('div', { class: 'storage-panel' });

  // Header
  const countBadge = el('span', { class: 'storage-count' });
  const clearBtn = el('button', {
    class: 'btn storage-clear-btn',
    textContent: 'Clear',
    title: 'Delete all storage events',
    onClick: () => clearStorage(),
  });
  const header = el('div', { class: 'storage-panel-header' }, [
    el('h3', { textContent: 'Storage' }),
    countBadge,
    clearBtn,
  ]);
  wrapper.appendChild(header);

  // Day column container (scrollable)
  const columnContainer = el('div', { class: 'storage-column-container' });
  wrapper.appendChild(columnContainer);

  // Fixed reference date for rendering — never goes stale across midnight.
  // Events are always remapped to this date; actual dates live in the data.
  const referenceDate = new Date(2000, 0, 1);

  const storageCol = createDayColumn(referenceDate, {
    onEventClick: (event) => {
      const baseEvent = (calendar.getState('events') || []).find(e => e.id === event.id) || event;
      calendar.selectEvent(baseEvent.id);
      calendar.showEventDialog(baseEvent, {}, () => calendar.reloadData());
    },
    onSlotClick: (_day, minutes) => {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      now.setMinutes(minutes);
      const dur = calendar.getSettings('quick_edit_step_minutes', 15) * 4; // 1 hour default
      const end = new Date(now.getTime() + dur * 60000);
      calendar.addEvent({
        start: toLocalISO(now),
        end: toLocalISO(end),
        duration_minutes: dur,
        extra_data: { storage: true, storage_day: 0 },
      });
      calendar.reloadData();
    },
    onAllDayClick: () => {
      calendar.addEvent({
        all_day: true,
        start: toLocalISO(new Date()),
        extra_data: { storage: true, storage_day: 0 },
      });
      calendar.reloadData();
    },
  }, {
    eventsProvider: makeStorageEventsProvider(0, referenceDate),
  });

  storageCol.column.dataset.storageDay = '0';
  columnContainer.appendChild(storageCol.allDayCell);
  columnContainer.appendChild(storageCol.column);

  function updateCountBadge() {
    const count = getStorageEvents().length;
    countBadge.textContent = count > 0 ? `(${count})` : '';
  }

  function refresh() {
    storageCol.update();
    updateCountBadge();
  }

  // Register the panel
  calendar.registerRightPanel(wrapper);

  // Stay current when events change
  calendar.subscribe('events', refresh);
  updateCountBadge();

  // ── Scroll sync with main view ──────────────────────────────────────────

  const mainContainer = document.getElementById('calendar-container');
  let syncing = false;

  function syncScroll(source, target) {
    if (syncing) return;
    syncing = true;
    target.scrollTop = source.scrollTop;
    syncing = false;
  }

  if (mainContainer) {
    mainContainer.addEventListener('scroll', () => syncScroll(mainContainer, columnContainer));
    columnContainer.addEventListener('scroll', () => syncScroll(columnContainer, mainContainer));
  }

  // ── Drag integration ────────────────────────────────────────────────────

  calendar.on('drag:drop', (payload) => {
    if (payload.mode !== 'move') return;
    const toStorage = payload.targetColumn?.closest('#right-panel');
    const fromStorage = payload.originColumn?.closest('#right-panel');

    if (toStorage && !fromStorage) {
      // Main → Storage: keep date, set time from drop position
      payload.handled = true;
      moveToStorageAtTime(payload.eventId, payload.snappedDelta);
    } else if (!toStorage && fromStorage) {
      // Storage → Day column: use target day + drop position time
      payload.handled = true;
      const targetDay = new Date(payload.targetColumn.dataset.date);
      moveFromStorageToDay(payload.eventId, targetDay, payload.snappedDelta);
    }
  });

  // ── Search integration ──────────────────────────────────────────────────

  calendar.emit('search:registerScope', {
    key: 'storage',
    label: 'S[t]orage',
    hoverText: 'Include storage events',
    defaultOn: false,
  });

  // ── Keyboard actions ────────────────────────────────────────────────────

  function persistOpenState() {
    if (calendar.getExtensionSetting('remember_open', true)) {
      calendar.setExtensionSetting('panel_open', calendar.isRightPanelOpen());
    }
  }

  function ensureOpen() {
    if (!calendar.isRightPanelOpen()) {
      calendar.showRightPanel();
      persistOpenState();
    }
  }

  calendar.registerAction('storage.toggle', {
    name: 'Toggle storage panel',
    category: 'Storage',
    defaults: ['s'],
    handler: () => { calendar.toggleRightPanel(); persistOpenState(); },
  });

  calendar.registerAction('storage.toggle-focus', {
    name: 'Toggle focus storage/main',
    category: 'Storage',
    defaults: ['Shift+s'],
    handler: () => {
      // If a storage event is selected, deselect (return to main)
      const sel = calendar.getSelectedEvent();
      if (sel?.extra_data?.storage) {
        calendar.selectEvent(null);
        return;
      }
      // Otherwise, open panel and select first storage event
      ensureOpen();
      const first = getStorageEvents()[0];
      if (first) calendar.selectEvent(first.id);
    },
  });

  calendar.registerAction('storage.smart-move', {
    name: 'Move selected event to/from storage',
    category: 'Storage',
    defaults: ['Ctrl+Shift+s'],
    handler: async () => {
      const sel = calendar.getSelectedEvent();
      if (!sel) return;
      if (sel.extra_data?.storage) {
        // Restore: use forEachSelected for multi-select support
        await calendar.forEachSelected(async (event) => {
          if (event.extra_data?.storage) await restoreFromStorage(event.id);
        }, 'Restore from storage');
      } else {
        ensureOpen();
        await calendar.forEachSelected(async (event) => {
          if (!event.extra_data?.storage) await moveToStorage(event.id);
        }, 'Move to storage');
      }
    },
  });

  calendar.registerAction('storage.move-to', {
    name: 'Move selected event to storage',
    category: 'Storage',
    defaults: [],
    handler: async () => {
      const sel = calendar.getSelectedEvent();
      if (!sel || sel.extra_data?.storage) return;
      ensureOpen();
      await calendar.forEachSelected(async (event) => {
        if (!event.extra_data?.storage) await moveToStorage(event.id);
      }, 'Move to storage');
    },
  });

  calendar.registerAction('storage.move-from', {
    name: 'Move selected event from storage',
    category: 'Storage',
    defaults: [],
    handler: async () => {
      const sel = calendar.getSelectedEvent();
      if (!sel?.extra_data?.storage) return;
      await calendar.forEachSelected(async (event) => {
        if (event.extra_data?.storage) await restoreFromStorage(event.id);
      }, 'Restore from storage');
    },
  });

  calendar.registerAction('storage.focus', {
    name: 'Focus storage panel',
    category: 'Storage',
    defaults: [],
    handler: () => {
      ensureOpen();
      const first = getStorageEvents()[0];
      if (first) calendar.selectEvent(first.id);
    },
  });

  calendar.registerAction('storage.focus-back', {
    name: 'Focus main view',
    category: 'Storage',
    defaults: [],
    handler: () => {
      const sel = calendar.getSelectedEvent();
      if (sel?.extra_data?.storage) calendar.selectEvent(null);
    },
  });

  calendar.registerAction('storage.clear', {
    name: 'Clear all storage events',
    category: 'Storage',
    defaults: [],
    handler: () => clearStorage(),
  });

  calendar.registerAction('search.scope-storage', {
    name: 'Toggle Storage search scope',
    category: 'Search',
    defaults: ['Alt+Shift+o'],
    handler: () => {
      // Toggle via bus — the search panel listens for scope toggles
      const scopeCheckbox = document.querySelector('#scope-storage');
      if (scopeCheckbox) {
        scopeCheckbox.checked = !scopeCheckbox.checked;
        scopeCheckbox.dispatchEvent(new Event('change'));
      }
    },
  });
}
