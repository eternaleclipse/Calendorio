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
 *
 * Supports multiple named tabs — each tab maps to a different storage_day value.
 * Tab metadata is persisted in storage_tabs.json.
 */

import { el, clearChildren } from '../util/dom.js';
import { resolveTime } from '../util/time-calc.js';
import { addDays, minutesSinceMidnight, toLocalISO, toDateISO } from '../util/date.js';
import { createDayColumn } from '../components/day-column.js';
import { makeDialog, promptDate, promptConflict, stripMeta } from '../util/copy-helpers.js';

export const dependencies = ['undo'];
export const optionalDependencies = ['search_panel'];

export function activate(calendar) {

  // ── Settings ─────────────────────────────────────────────────────────────

  calendar.registerSettings('Storage Area', [
    { key: 'panel_width', label: 'Panel width (px)', type: 'number', min: 120, max: 600, default: 280, suffix: 'px' },
    { key: 'remember_open', label: 'Remember open/closed across restarts', type: 'checkbox', default: true },
    { key: 'remember_active_tab', label: 'Remember active tab across restarts', type: 'checkbox', default: true },
    { key: 'confirm_delete_tab', label: 'Confirm before deleting tab', type: 'checkbox', default: true },
    { key: 'confirm_clear_tab', label: 'Confirm before clearing tab', type: 'checkbox', default: true },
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

  // ── Tab persistence ─────────────────────────────────────────────────────

  const TABS_FILE = 'storage_tabs.json';

  function loadTabs() {
    const data = calendar.readDataFile(TABS_FILE);
    return data?.tabs ?? [{ id: 0, name: 'Storage' }];
  }

  async function saveTabs() {
    await calendar.writeDataFile(TABS_FILE, { tabs });
  }

  let tabs = loadTabs();
  let activeTabId = calendar.getExtensionSetting('remember_active_tab', true)
    ? (calendar.getExtensionSetting('active_tab_id', tabs[0].id))
    : tabs[0].id;
  // Ensure activeTabId still exists
  if (!tabs.find(t => t.id === activeTabId)) activeTabId = tabs[0].id;

  function nextTabId() { return Math.max(...tabs.map(t => t.id)) + 1; }
  function getActiveTab() { return tabs.find(t => t.id === activeTabId); }

  function persistActiveTab() {
    if (calendar.getExtensionSetting('remember_active_tab', true)) {
      calendar.setExtensionSetting('active_tab_id', activeTabId);
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  function getStorageEvents(storageDay = activeTabId) {
    return (calendar.getState('events') || [])
      .filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === storageDay);
  }

  function stripStorageFlags(extraData) {
    const { storage, storage_day, ...rest } = extraData || {};
    // Explicit undefined so updateEvent's extra_data deep-merge clears the keys
    // (undefined values are dropped by JSON.stringify on save)
    return { ...rest, storage: undefined, storage_day: undefined };
  }

  function eventsForDay(allEvents, day) {
    const ymd = toDateISO(day);
    return allEvents.filter(ev => ev.start && ev.start.slice(0, 10) === ymd && !ev.extra_data?.storage);
  }

  // ── Data operations ─────────────────────────────────────────────────────

  async function moveToStorage(eventId) {
    const event = (calendar.getState('events') || []).find(e => e.id === eventId);
    if (!event || event.extra_data?.storage) return;
    const existing = event.extra_data ?? {};
    await calendar.updateEvent(eventId, {
      extra_data: { ...existing, storage: true, storage_day: activeTabId },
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
      extra_data: { ...existing, storage: true, storage_day: activeTabId },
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
    const storageEvents = getStorageEvents(activeTabId);
    if (storageEvents.length === 0) {
      calendar.showToast('No events in this tab', { type: 'info', duration: 2000 });
      return;
    }
    const tabName = getActiveTab().name;
    if (calendar.getExtensionSetting('confirm_clear_tab', true)) {
      if (!confirm(`Delete all ${storageEvents.length} event(s) in "${tabName}"?`)) return;
    }

    calendar.beginUndoGroup(`Clear storage tab "${tabName}" (${storageEvents.length} events)`);
    for (const event of storageEvents) {
      await calendar.deleteEvent(event.id);
    }
    calendar.endUndoGroup();
    calendar.reloadData();
  }

  // ── Copy/Move storage to calendar date ──────────────────────────────────

  async function copyStorageToDate(tabId, targetDate) {
    const srcEvents = getStorageEvents(tabId);
    if (srcEvents.length === 0) {
      calendar.showToast('No events to copy', { type: 'info', duration: 2000 });
      return;
    }
    const allEvents = calendar.getState('events') || [];
    const destEvents = eventsForDay(allEvents, targetDate);
    const destTitles = new Set(destEvents.map(e => e.title));
    const label = toDateISO(targetDate);
    let rememberedAction = null;

    calendar.beginUndoGroup(`Copy storage to ${label} (${srcEvents.length} event(s))`);
    try {
      for (const ev of srcEvents) {
        const prepared = stripMeta(ev);
        // Strip storage flags
        const { storage, storage_day, ...cleanExtra } = prepared.extra_data || {};
        prepared.extra_data = Object.keys(cleanExtra).length > 0 ? cleanExtra : undefined;

        // Preserve time-of-day, set date to target
        const resolved = resolveTime(ev);
        const startMin = minutesSinceMidnight(resolved.start);
        const newStart = new Date(targetDate);
        newStart.setHours(0, 0, 0, 0);
        newStart.setMinutes(startMin);
        prepared.start = toLocalISO(newStart);
        if (ev.end && !ev.all_day) {
          const endMin = minutesSinceMidnight(resolved.end);
          const newEnd = new Date(targetDate);
          newEnd.setHours(0, 0, 0, 0);
          newEnd.setMinutes(endMin);
          prepared.end = toLocalISO(newEnd);
        }

        // Conflict check
        if (destTitles.has(ev.title)) {
          let action;
          if (rememberedAction) {
            action = rememberedAction;
          } else {
            const res = await promptConflict(ev.title, label);
            if (res.remember) rememberedAction = res.action;
            action = res.action;
          }
          if (action === 'old') continue;
          if (action === 'new') {
            for (const existing of destEvents.filter(e => e.title === ev.title)) {
              await calendar.deleteEvent(existing.id);
            }
          }
        }

        await calendar.addEvent(prepared);
      }
    } finally {
      calendar.endUndoGroup();
    }
    await calendar.reloadData();
    calendar.showToast(`Copied ${srcEvents.length} event(s) to ${label}`, { duration: 2500 });
  }

  async function moveStorageToDate(tabId, targetDate) {
    const srcEvents = getStorageEvents(tabId);
    if (srcEvents.length === 0) {
      calendar.showToast('No events to move', { type: 'info', duration: 2000 });
      return;
    }
    const allEvents = calendar.getState('events') || [];
    const destEvents = eventsForDay(allEvents, targetDate);
    const destTitles = new Set(destEvents.map(e => e.title));
    const label = toDateISO(targetDate);
    let rememberedAction = null;

    calendar.beginUndoGroup(`Move storage to ${label} (${srcEvents.length} event(s))`);
    try {
      for (const ev of srcEvents) {
        // Conflict check
        if (destTitles.has(ev.title)) {
          let action;
          if (rememberedAction) {
            action = rememberedAction;
          } else {
            const res = await promptConflict(ev.title, label);
            if (res.remember) rememberedAction = res.action;
            action = res.action;
          }
          if (action === 'old') continue;
          if (action === 'new') {
            for (const existing of destEvents.filter(e => e.title === ev.title)) {
              await calendar.deleteEvent(existing.id);
            }
          }
        }

        // Preserve time-of-day, set date to target, strip storage flags
        const resolved = resolveTime(ev);
        const startMin = minutesSinceMidnight(resolved.start);
        const newStart = new Date(targetDate);
        newStart.setHours(0, 0, 0, 0);
        newStart.setMinutes(startMin);
        const changes = {
          start: toLocalISO(newStart),
          extra_data: stripStorageFlags(ev.extra_data),
        };
        if (ev.end && !ev.all_day) {
          const endMin = minutesSinceMidnight(resolved.end);
          const newEnd = new Date(targetDate);
          newEnd.setHours(0, 0, 0, 0);
          newEnd.setMinutes(endMin);
          changes.end = toLocalISO(newEnd);
        }
        await calendar.updateEvent(ev.id, changes);
      }
    } finally {
      calendar.endUndoGroup();
    }
    await calendar.reloadData();
    calendar.showToast(`Moved ${srcEvents.length} event(s) to ${label}`, { duration: 2500 });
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

  // Fixed reference date for rendering — never goes stale across midnight.
  // Events are always remapped to this date; actual dates live in the data.
  const referenceDate = new Date(2000, 0, 1);

  // Swappable events provider — updated on tab switch
  let currentProvider = makeStorageEventsProvider(activeTabId, referenceDate);

  // ── Tab bar ─────────────────────────────────────────────────────────────

  const tabBar = el('div', { class: 'storage-tab-bar' });
  const countBadge = el('span', { class: 'storage-count' });
  const clearBtn = el('button', {
    class: 'btn storage-clear-btn',
    textContent: 'Clear',
    title: 'Clear events in active tab',
    onClick: () => clearStorage(),
  });

  const header = el('div', { class: 'storage-panel-header' }, [tabBar, countBadge, clearBtn]);

  // Right-click on header area (not on a tab) → copy/move context menu
  header.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.storage-tab') || e.target.closest('.storage-tab-add')) return;
    e.preventDefault();
    e.stopPropagation();
    showCopyMoveMenu(e.clientX, e.clientY);
  });

  wrapper.appendChild(header);

  function renderTabBar() {
    clearChildren(tabBar);
    for (const tab of tabs) {
      const count = getStorageEvents(tab.id).length;
      const badge = count > 0 ? ` (${count})` : '';
      const tabBtn = el('button', {
        class: 'storage-tab' + (tab.id === activeTabId ? ' active' : ''),
        textContent: tab.name + badge,
        title: tab.name,
        dataset: { tabId: String(tab.id) },
      });
      tabBtn.addEventListener('click', () => switchTab(tab.id));
      tabBtn.addEventListener('auxclick', (e) => {
        if (e.button === 1 && tabs.length > 1) {
          e.preventDefault();
          handleDeleteTab(tab.id);
        }
      });
      tabBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showTabContextMenu(e.clientX, e.clientY, tab.id);
      });
      tabBar.appendChild(tabBtn);
    }
    // "+" button
    const addBtn = el('button', {
      class: 'storage-tab-add',
      textContent: '+',
      title: 'New tab',
    });
    addBtn.addEventListener('click', () => promptAndAddTab());
    tabBar.appendChild(addBtn);
  }

  function showTabContextMenu(x, y, tabId) {
    const tab = tabs.find(t => t.id === tabId);
    const items = [
      { label: 'Rename', action: () => handleRenameTab(tabId) },
    ];
    if (tabs.length > 1) {
      const evtCount = getStorageEvents(tabId).length;
      items.push({
        label: evtCount > 0 ? `Delete tab (${evtCount} events)` : 'Delete tab',
        danger: true,
        action: () => handleDeleteTab(tabId),
      });
    }
    items.push('separator');
    addCopyMoveItems(items, tabId);
    calendar.showContextMenu(x, y, items);
  }

  function showCopyMoveMenu(x, y) {
    const items = [];
    addCopyMoveItems(items, activeTabId);
    if (items.length > 0) calendar.showContextMenu(x, y, items);
  }

  function addCopyMoveItems(items, tabId) {
    const tab = tabs.find(t => t.id === tabId);
    const name = tab?.name || 'Storage';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const tomorrow = addDays(today, 1);

    items.push({ label: `Copy / Move "${name}"\u2026`, children: [
      { label: 'Copy to Today', action: () => copyStorageToDate(tabId, today) },
      { label: 'Copy to Tomorrow', action: () => copyStorageToDate(tabId, tomorrow) },
      { label: 'Copy to Another Date\u2026', action: async () => {
        const target = await promptDate(`Copy "${name}" to date`, today);
        if (target) await copyStorageToDate(tabId, target);
      }},
      'separator',
      { label: 'Move to Today', action: () => moveStorageToDate(tabId, today) },
      { label: 'Move to Tomorrow', action: () => moveStorageToDate(tabId, tomorrow) },
      { label: 'Move to Another Date\u2026', action: async () => {
        const target = await promptDate(`Move "${name}" to date`, today);
        if (target) await moveStorageToDate(tabId, target);
      }},
    ]});
  }

  // ── Tab management ──────────────────────────────────────────────────────

  async function promptAndAddTab() {
    const d = makeDialog();
    const h = document.createElement('h3');
    h.textContent = 'New storage tab';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input prompt-input';
    input.placeholder = 'Tab name';
    const row = document.createElement('div');
    row.className = 'prompt-actions';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.className = 'btn';
    const ok = document.createElement('button');
    ok.textContent = 'Create';
    ok.className = 'btn btn-primary';

    const result = await new Promise(resolve => {
      const finish = (v) => { d.close(); resolve(v); };
      cancel.addEventListener('click', () => finish(null));
      ok.addEventListener('click', () => {
        const v = input.value.trim();
        if (!v) return;
        finish(v);
      });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') ok.click();
        if (e.key === 'Escape') cancel.click();
      });
      row.appendChild(cancel);
      row.appendChild(ok);
      d.el.appendChild(h);
      d.el.appendChild(input);
      d.el.appendChild(row);
      d.open();
      input.focus();
    });

    if (!result) return;
    const id = nextTabId();
    tabs.push({ id, name: result });
    await saveTabs();
    switchTab(id);
  }

  async function handleRenameTab(tabId) {
    const tab = tabs.find(t => t.id === tabId);
    if (!tab) return;

    const d = makeDialog();
    const h = document.createElement('h3');
    h.textContent = 'Rename tab';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input prompt-input';
    input.value = tab.name;
    const row = document.createElement('div');
    row.className = 'prompt-actions';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.className = 'btn';
    const ok = document.createElement('button');
    ok.textContent = 'Rename';
    ok.className = 'btn btn-primary';

    const result = await new Promise(resolve => {
      const finish = (v) => { d.close(); resolve(v); };
      cancel.addEventListener('click', () => finish(null));
      ok.addEventListener('click', () => {
        const v = input.value.trim();
        if (!v) return;
        finish(v);
      });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') ok.click();
        if (e.key === 'Escape') cancel.click();
      });
      row.appendChild(cancel);
      row.appendChild(ok);
      d.el.appendChild(h);
      d.el.appendChild(input);
      d.el.appendChild(row);
      d.open();
      input.select();
    });

    if (!result || result === tab.name) return;
    tab.name = result;
    await saveTabs();
    renderTabBar();
  }

  async function handleDeleteTab(tabId) {
    if (tabs.length <= 1) return;
    const tab = tabs.find(t => t.id === tabId);
    if (!tab) return;

    const evtCount = getStorageEvents(tabId).length;
    if (calendar.getExtensionSetting('confirm_delete_tab', true)) {
      const msg = evtCount > 0
        ? `Delete tab "${tab.name}" and its ${evtCount} event(s)?`
        : `Delete tab "${tab.name}"?`;
      if (!confirm(msg)) return;
    }
    if (evtCount > 0) {
      calendar.beginUndoGroup(`Delete storage tab "${tab.name}" (${evtCount} events)`);
      for (const ev of getStorageEvents(tabId)) {
        await calendar.deleteEvent(ev.id);
      }
      calendar.endUndoGroup();
    }

    tabs = tabs.filter(t => t.id !== tabId);
    await saveTabs();

    if (activeTabId === tabId) {
      switchTab(tabs[0].id);
    } else {
      renderTabBar();
    }
    calendar.reloadData();
  }

  // ── Tab switching ───────────────────────────────────────────────────────

  function switchTab(tabId) {
    if (!tabs.find(t => t.id === tabId)) return;
    activeTabId = tabId;
    currentProvider = makeStorageEventsProvider(tabId, referenceDate);
    storageCol.column.dataset.storageDay = String(tabId);
    storageCol.update();
    renderTabBar();
    updateCountBadge();
    persistActiveTab();
    // Auto-select first event on new tab so arrow keys stay in storage
    const first = getStorageEvents(tabId)[0];
    if (first) calendar.selectEvent(first.id);
  }

  // ── Day column ──────────────────────────────────────────────────────────

  const columnContainer = el('div', { class: 'storage-column-container' });
  wrapper.appendChild(columnContainer);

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
      const dur = calendar.getSettings('quick_edit_step_minutes', 15) * 4;
      const end = new Date(now.getTime() + dur * 60000);
      calendar.addEvent({
        start: toLocalISO(now),
        end: toLocalISO(end),
        duration_minutes: dur,
        extra_data: { storage: true, storage_day: activeTabId },
      });
      calendar.reloadData();
    },
    onAllDayClick: () => {
      calendar.addEvent({
        all_day: true,
        start: toLocalISO(new Date()),
        extra_data: { storage: true, storage_day: activeTabId },
      });
      calendar.reloadData();
    },
  }, {
    eventsProvider: () => currentProvider(),
  });

  storageCol.column.dataset.storageDay = String(activeTabId);
  columnContainer.appendChild(storageCol.allDayCell);
  columnContainer.appendChild(storageCol.column);

  function updateCountBadge() {
    const count = getStorageEvents(activeTabId).length;
    countBadge.textContent = count > 0 ? `(${count})` : '';
  }

  function refresh() {
    storageCol.update();
    renderTabBar();
    updateCountBadge();
  }

  // Initial render
  renderTabBar();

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

  // ── Dialog hooks: propagate storage context to new events ───────────────

  calendar.on('eventDialog:opened', ({ event, modal, formData, isNew }) => {
    if (!isNew || formData.extra_data?.storage) return;
    const sel = calendar.getSelectedEvent();
    if (sel?.extra_data?.storage) {
      formData._storageContext = { storage: true, storage_day: activeTabId };
    }
  });

  calendar.on('eventDialog:saving', ({ changes, formData }) => {
    if (formData._storageContext) {
      changes.extra_data = { ...(changes.extra_data || {}), ...formData._storageContext };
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
      const first = getStorageEvents(activeTabId)[0];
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
      const first = getStorageEvents(activeTabId)[0];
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
    name: 'Clear events in selected storage tab',
    category: 'Storage',
    defaults: [],
    handler: () => clearStorage(),
  });

  // ── Tab keyboard actions ────────────────────────────────────────────────

  calendar.registerAction('storage.prev-tab', {
    name: 'Goto previous storage tab',
    category: 'Storage',
    defaults: [],
    handler: () => {
      const idx = tabs.findIndex(t => t.id === activeTabId);
      if (idx > 0) switchTab(tabs[idx - 1].id);
    },
  });

  calendar.registerAction('storage.next-tab', {
    name: 'Goto next storage tab',
    category: 'Storage',
    defaults: [],
    handler: () => {
      const idx = tabs.findIndex(t => t.id === activeTabId);
      if (idx < tabs.length - 1) switchTab(tabs[idx + 1].id);
    },
  });

  calendar.registerAction('storage.move-to-next-tab', {
    name: 'Move selected event to next storage tab',
    category: 'Storage',
    defaults: [],
    handler: async () => {
      const idx = tabs.findIndex(t => t.id === activeTabId);
      if (idx >= tabs.length - 1) return;
      const targetTabId = tabs[idx + 1].id;
      await calendar.forEachSelected(async (event) => {
        if (!event.extra_data?.storage) return;
        const existing = event.extra_data ?? {};
        await calendar.updateEvent(event.id, {
          extra_data: { ...existing, storage_day: targetTabId },
        });
      }, 'Move to next storage tab');
    },
  });

  calendar.registerAction('storage.move-to-prev-tab', {
    name: 'Move selected event to previous storage tab',
    category: 'Storage',
    defaults: [],
    handler: async () => {
      const idx = tabs.findIndex(t => t.id === activeTabId);
      if (idx <= 0) return;
      const targetTabId = tabs[idx - 1].id;
      await calendar.forEachSelected(async (event) => {
        if (!event.extra_data?.storage) return;
        const existing = event.extra_data ?? {};
        await calendar.updateEvent(event.id, {
          extra_data: { ...existing, storage_day: targetTabId },
        });
      }, 'Move to previous storage tab');
    },
  });

  calendar.registerAction('storage.new-tab', {
    name: 'Create storage tab',
    category: 'Storage',
    defaults: [],
    handler: () => promptAndAddTab(),
  });

  calendar.registerAction('storage.rename-tab', {
    name: 'Rename selected storage tab',
    category: 'Storage',
    defaults: [],
    handler: () => handleRenameTab(activeTabId),
  });

  calendar.registerAction('storage.delete-tab', {
    name: 'Delete selected storage tab',
    category: 'Storage',
    defaults: [],
    handler: () => handleDeleteTab(activeTabId),
  });

  calendar.registerAction('storage.tab-menu', {
    name: 'Open selected storage tab menu',
    category: 'Storage',
    defaults: [],
    handler: () => {
      const tabBtn = tabBar.querySelector(`.storage-tab[data-tab-id="${activeTabId}"]`);
      if (!tabBtn) return;
      const rect = tabBtn.getBoundingClientRect();
      showTabContextMenu(rect.left, rect.bottom, activeTabId);
    },
  });

  calendar.registerAction('storage.next-event', {
    name: 'Select next event in storage',
    category: 'Storage',
    defaults: [],
    handler: () => {
      const events = getStorageEvents(activeTabId);
      if (events.length === 0) return;
      const currentId = calendar.getState('selectedEventId');
      const idx = events.findIndex(e => e.id === currentId);
      if (idx < events.length - 1) {
        calendar.selectEvent(events[idx + 1].id);
      }
    },
  });

  calendar.registerAction('storage.prev-event', {
    name: 'Select previous event in storage',
    category: 'Storage',
    defaults: [],
    handler: () => {
      const events = getStorageEvents(activeTabId);
      if (events.length === 0) return;
      const currentId = calendar.getState('selectedEventId');
      const idx = events.findIndex(e => e.id === currentId);
      if (idx > 0) {
        calendar.selectEvent(events[idx - 1].id);
      }
    },
  });

  calendar.registerAction('search.scope-storage', {
    name: 'Toggle Storage search scope',
    category: 'Search',
    defaults: ['Alt+Shift+o'],
    handler: () => {
      const scopeCheckbox = document.querySelector('#scope-storage');
      if (scopeCheckbox) {
        scopeCheckbox.checked = !scopeCheckbox.checked;
        scopeCheckbox.dispatchEvent(new Event('change'));
      }
    },
  });

  // ── Key interceptor: context-specific overrides when storage is focused ──

  const storageKeyMap = {
    'Ctrl+ArrowLeft': 'storage.prev-tab',
    'Ctrl+h': 'storage.prev-tab',
    'Ctrl+ArrowRight': 'storage.next-tab',
    'Ctrl+l': 'storage.next-tab',
    'Shift+ArrowLeft': 'storage.move-to-prev-tab',
    'Shift+h': 'storage.move-to-prev-tab',
    'Shift+ArrowRight': 'storage.move-to-next-tab',
    'Shift+l': 'storage.move-to-next-tab',
    'ArrowDown': 'storage.next-event',
    'j': 'storage.next-event',
    'ArrowUp': 'storage.prev-event',
    'k': 'storage.prev-event',
  };

  let uninstallInterceptor = null;

  calendar.subscribe('selectedEventId', () => {
    const sel = calendar.getSelectedEvent();
    if (sel?.extra_data?.storage && !uninstallInterceptor) {
      uninstallInterceptor = calendar.pushKeyInterceptor((e) => {
        const combo = calendar.eventToCombo(e);
        if (!combo) return false;
        const actionId = storageKeyMap[combo];
        if (actionId) {
          e.preventDefault();
          calendar.fireAction(actionId);
          return true;
        }
        return false;
      });
    } else if (!sel?.extra_data?.storage && uninstallInterceptor) {
      uninstallInterceptor();
      uninstallInterceptor = null;
    }
  });

  // ── Orphan recovery: reassign storage events to active tab if their tab was deleted ──

  calendar.on('event:restored', ({ event }) => {
    if (!event.extra_data?.storage) return;
    const tabExists = tabs.some(t => t.id === event.extra_data.storage_day);
    if (!tabExists) {
      calendar.updateEvent(event.id, {
        extra_data: { ...event.extra_data, storage_day: activeTabId },
      });
    }
  });
}
