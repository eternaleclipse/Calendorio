import { init as storageInit, load, loadKeyboardShortcuts, saveSettings, startWatching } from './storage.js';
import { batchSet, get, set, getSettings, subscribe } from './state.js';
import * as keyboard from './keyboard.js';
import { bus } from './util/event-bus.js';
import { showToast } from './util/toast.js';
import { log, initLogger, setupBusLogging, captureGlobalErrors } from './util/logger.js';
import { initPlatform, getPlatform, isNarrowScreen } from './util/platform.js';
import { APP_VERSION } from './consts.js';
import { createHeaderBar } from './components/header-bar.js';
import { createCalendarPanel } from './components/calendar-panel.js';
import { renderView, refreshView, setHeaderBar } from './core/view-manager.js';

import { selectEvent } from './core/selection.js';
import { loadExtension, setHeaderBarForExtensions, setReloadFunction } from './core/extensions.js';
import { createViewCallbacks } from './core/view-callbacks.js';



// ── Shared helpers ────────────────────────────────────────────────────────────

async function reloadAndRefresh() {
  const data = await load();
  batchSet({
    events: data.events,
    calendars: data.calendars,
    settings: data.settings,
    deletedEvents: data.deletedEvents,
    deletedCalendars: data.deletedCalendars,
  });
  bus.emit('data:reloaded', {
    events: data.events,
    calendars: data.calendars,
    settings: data.settings,
    deletedEvents: data.deletedEvents,
    deletedCalendars: data.deletedCalendars,
  });
}

function doRenderView() {
  renderView(viewCallbacks);
}

function toggleSidebar() {
  const sidebar = document.getElementById('calendar-panel');
  if (isNarrowScreen()) {
    sidebar.classList.toggle('open');
  } else {
    sidebar.classList.toggle('collapsed');
  }
}

// viewCallbacks is created after helpers are defined but before init() runs
const viewCallbacks = createViewCallbacks({ reloadAndRefresh, renderView: doRenderView });

// ── Dynamic extension loading ─────────────────────────────────────────────────

async function loadAllExtensions() {
  const extUrls = window.storageBackend?.getExtensionUrls?.() ?? [];
  const loaded = [];
  const failed = [];

  for (const { entry, url } of extUrls) {
    try {
      const mod = await import(url);
      loadExtension(mod, entry);
      loaded.push(entry);
    } catch (e) {
      log.error(`Extension failed to load: "${entry}" — ${e.message}`);
      if (e.stack) log.error(`Stack: ${e.stack}`);
      failed.push(entry);
    }
  }

  log.info(`Loaded ${loaded.length} extension(s): ${loaded.join(', ') || '(none)'}`);
  if (failed.length > 0) {
    log.warn(`Failed extension(s): ${failed.join(', ')}`);
    showToast(
      `Failed to load extension(s): ${failed.join(', ')}. Check the logs for details.`,
      { type: 'warn', duration: 10000 }
    );
  }
}

// ── Bus event handlers ───────────────────────────────────────────────────────

function initBusHandlers() {
  bus.on('selection:restore', () => {
    const selId = get('selectedEventId');
    if (selId) selectEvent(selId, { preserveMulti: true, recurrenceDate: get('selectedRecurrenceDate') });
  });

  bus.on('softUndo:navigate', ({ date, view }) => {
    set('currentDate', date);
    set('currentView', view);
    doRenderView();
  });

  bus.on('softUndo:select', ({ id }) => {
    selectEvent(id);
  });

  bus.on('navigate', ({ date }) => {
    set('currentDate', date);
    doRenderView();
  });

  bus.on('viewChange', ({ view, ndayCount }) => {
    set('currentView', view);
    if (ndayCount !== undefined) set('ndayCount', ndayCount);
    doRenderView();
  });

  // External data reload request (e.g. from undo extension)
  bus.on('data:reload', () => reloadAndRefresh());

  // Automatically refresh when events/calendars change (loads from disk to ensure consistency)
  bus.on('event:created', () => reloadAndRefresh());
  bus.on('event:updated', () => reloadAndRefresh());
  bus.on('event:deleted', () => reloadAndRefresh());
  bus.on('calendar:created', () => reloadAndRefresh());
  bus.on('calendar:updated', () => reloadAndRefresh());
  bus.on('calendar:deleted', () => reloadAndRefresh());

  // refresh_watcher extension emits this after user clicks Refresh
  bus.on('navigate:refresh', () => doRenderView());

  // Extensions emit this to persist core settings changes.
  // State update is immediate (so reads see the new value); disk write is
  // debounced (rapid zoom would otherwise cause I/O storms).
  let settingsSaveTimer = null;
  bus.on('settings:update', (changes) => {
    const updated = { ...getSettings(), ...changes };
    set('settings', updated);
    clearTimeout(settingsSaveTimer);
    settingsSaveTimer = setTimeout(() => saveSettings(getSettings()), 300);
  });
}

// ── Reactive subscriptions ───────────────────────────────────────────────────

function initSubscriptions() {
  subscribe('events', () => refreshView());
  subscribe('calendars', () => {
    // calendar panel re-renders itself via its own subscription; just refresh calendar
    refreshView();
  });

  // Keep zoom CSS in sync with settings; full re-render when zoom changes
  let lastZoom = getSettings('zoom_hour_height_px') ?? 72;
  subscribe('settings', (s) => {
    const zoom = s?.zoom_hour_height_px ?? 72;
    document.documentElement.style.setProperty('--px-per-minute', zoom / 60);
    if (zoom !== lastZoom) {
      lastZoom = zoom;
      doRenderView();
    }
  });

  // Persist last view when save_last_view is enabled
  subscribe('currentView', () => {
    const settings = getSettings();
    if (!settings?.save_last_view) return;
    const updated = { ...settings, last_view: get('currentView') };
    set('settings', updated);
    saveSettings(updated);
  });

  // Persist last date when save_last_date is enabled
  subscribe('currentDate', () => {
    const settings = getSettings();
    if (!settings?.save_last_date) return;
    const updated = { ...settings, last_date: get('currentDate')?.toISOString() };
    set('settings', updated);
    saveSettings(updated);
  });
}

// ── Init ──────────────────────────────────────────────────────────────────────

async function init() {
  // Capture global errors as early as possible
  captureGlobalErrors();

  // Set platform class on <html> for platform-specific CSS
  initPlatform();
  const platform = getPlatform();

  await storageInit();

  const data = await load();
  const s = data.settings;

  // Initialize logger from settings (preload already started writing to the log file,
  // this sets the correct level for the renderer side)
  initLogger(s);
  log.info(`Calendorio v${APP_VERSION} starting — platform: ${platform}`);
  log.info(`Data loaded: ${data.events.length} events, ${data.calendars.length} calendars`);

  const restoredView = s.save_last_view && s.last_view ? s.last_view : (s.default_view || 'week');
  const restoredDate = s.save_last_date && s.last_date ? new Date(s.last_date) : new Date();

  batchSet({
    events: data.events,
    calendars: data.calendars,
    settings: s,
    deletedEvents: data.deletedEvents,
    deletedCalendars: data.deletedCalendars,
    currentView: restoredView,
    currentDate: restoredDate,
    selectedEventId: null,
    ndayCount: s.nday_count ?? (isNarrowScreen() ? 3 : 5),
  });

  // Apply zoom level from settings to CSS
  document.documentElement.style.setProperty('--px-per-minute', (s.zoom_hour_height_px ?? 72) / 60);

  // Load keyboard shortcuts from dedicated file, fall back to settings for backward compat
  const savedShortcuts = loadKeyboardShortcuts();
  const shortcuts = Object.keys(savedShortcuts).length > 0
    ? savedShortcuts
    : (getSettings('keyboard_shortcuts', {}));
  keyboard.init(shortcuts);

  // Load extensions (must run before header bar so extensions can register widgets)
  setReloadFunction(reloadAndRefresh);
  await loadAllExtensions();

  // Check for shortcut collisions after all extensions have registered their actions
  const collisions = keyboard.getCollisions();
  if (collisions.length > 0) {
    for (const { combo, actionIds } of collisions) {
      log.warn(`Shortcut collision: "${combo}" is bound to: ${actionIds.join(', ')}`);
    }
    showToast(
      `${collisions.length} shortcut collision(s) detected — check logs or Shift+? to fix`,
      { type: 'warn', duration: 8000 }
    );
  }

  // Start file watcher for external changes (e.g. Syncthing).
  // Extensions register callbacks via calendar.onExternalChange().
  startWatching();

  // Auto-log bus events now that extensions are loaded
  setupBusLogging(bus);

  // Header bar
  const headerBar = createHeaderBar(document.getElementById('header-bar'), {
    onViewChange: () => doRenderView(),
    onNavigate: () => doRenderView(),
    onToggleSidebar: toggleSidebar,
  });
  setHeaderBar(headerBar);
  setHeaderBarForExtensions(headerBar);

  // Calendar panel (search panel is prepended by search_panel extension above this)
  const sidebarEl = document.getElementById('calendar-panel');
  createCalendarPanel(sidebarEl, () => refreshView());

  initBusHandlers();

  // ── Initial render ────────────────────────────────────────────────────────

  doRenderView();

  initSubscriptions();
}

// Start the app
init().catch(err => {
  log.error(`Failed to initialize: ${err.message}`);
  if (err.stack) log.error(`Stack: ${err.stack}`);
  document.body.innerHTML = `<div style="padding:40px;color:#ef4444;">
    <h1>Failed to start</h1>
    <pre>${err.message}\n${err.stack}</pre>
  </div>`;
});
