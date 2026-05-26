import { init as storageInit, load, loadKeyboardShortcuts, saveSettings, startWatching } from './storage.js';
import { batchSet, get, set, getSettings, subscribe } from './state.js';
import * as keyboard from './keyboard.js';
import { bus } from './util/event-bus.js';
import { log, initLogger, setLevel, setupBusLogging, captureGlobalErrors } from './util/logger.js';
import { initPlatform, getPlatform, isNarrowScreen } from './util/platform.js';
import { togglePanel } from './util/panels.js';
import { APP_VERSION } from './consts.js';
import { createHeaderBar } from './components/header-bar.js';
import { createCalendarPanel } from './components/calendar-panel.js';
import { renderView, refreshView, setHeaderBar } from './core/view-manager.js';

import { selectEvent } from './core/selection.js';
import { loadAllExtensions, checkShortcutCollisions, setHeaderBarForExtensions, setReloadFunction } from './core/extensions.js';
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
  togglePanel('calendar-panel');
}

// viewCallbacks is created after helpers are defined but before init() runs
const viewCallbacks = createViewCallbacks({ reloadAndRefresh, renderView: doRenderView });

// ── Bus event handlers ───────────────────────────────────────────────────────

function initBusHandlers() {
  bus.on('selection:restore', () => {
    const selId = get('selectedEventId');
    if (selId) selectEvent(selId, { preserveMulti: true, recurrenceDate: get('selectedRecurrenceDate') });
  });

  bus.on('navigate', ({ date, view }) => {
    set('currentDate', date);
    if (view !== undefined) set('currentView', view);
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
    log.verbose(`settings updated: ${Object.keys(changes).join(', ')}`);
    const updated = { ...getSettings(), ...changes };
    set('settings', updated);
    clearTimeout(settingsSaveTimer);
    settingsSaveTimer = setTimeout(() => saveSettings(getSettings()), 300);
  });
}

// ── Reactive subscriptions ───────────────────────────────────────────────────

function initZoomSubscription() {
  const currentPx = () =>
    getComputedStyle(document.documentElement).getPropertyValue('--px-per-minute').trim();
  let lastPx = currentPx();

  function refresh(render) {
    applyZoom(getSettings());
    const px = currentPx();
    if (px !== lastPx) {
      lastPx = px;
      if (render) doRenderView();
    }
  }

  subscribe('settings', () => refresh(true));
  // In fit mode the zoom tracks the window height.
  window.addEventListener('resize', () => {
    if (getSettings()?.zoom_fit_24h ?? true) refresh(true);
  });
  // Correct the initState estimate now that the grid is laid out.
  refresh(true);
}

function initViewPersistence() {
  subscribe('currentView', () => {
    const settings = getSettings();
    if (!settings?.save_last_view) return;
    const updated = { ...settings, last_view: get('currentView') };
    set('settings', updated);
    saveSettings(updated);
  });
}

function initDatePersistence() {
  subscribe('currentDate', () => {
    const settings = getSettings();
    if (!settings?.save_last_date) return;
    const updated = { ...settings, last_date: get('currentDate')?.toISOString() };
    set('settings', updated);
    saveSettings(updated);
  });
}

function initSubscriptions() {
  subscribe('events', () => refreshView());
  subscribe('calendars', () => refreshView());
  subscribe('settings', (s) => applyTheme(s?.theme));
  initZoomSubscription();
  initViewPersistence();
  initDatePersistence();
}

// ── Init helpers ─────────────────────────────────────────────────────────────

async function loadData() {
  await storageInit();
  const data = await load();
  initLogger(data.settings);
  if (window.storageBackend?.isDebugMode?.()) {
    setLevel('debug');
  }
  log.info(`Calendorio v${APP_VERSION} starting — platform: ${getPlatform()}`);
  log.info(`Data loaded: ${data.events.length} events, ${data.calendars.length} calendars`);
  return data;
}

function initState(data) {
  const s = data.settings;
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
  applyZoom(s);
  applyTheme(s.theme);
}

// Apply the colour theme by setting data-theme on <html>; theme CSS keys off it.
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme || 'midnight');
}

// px-per-minute that makes a full 24h day fit the time-grid viewport.
function fitZoomPxPerMinute() {
  const container = document.getElementById('calendar-container');
  if (!container || !container.clientHeight) {
    return ((window.innerHeight - 140) / 24) / 60; // pre-layout estimate
  }
  const headers = container.querySelector('.day-headers')?.offsetHeight || 50;
  const allday = container.querySelector('.all-day-row')?.offsetHeight || 0;
  const avail = container.clientHeight - headers - allday - 4;
  return Math.max(0.18, (avail / 24) / 60);
}

// Set the time-grid zoom: fit all 24h to screen by default, or the user's
// explicit hour-height once they've zoomed manually (zoom_fit_24h === false).
function applyZoom(s) {
  const fit = (s?.zoom_fit_24h ?? true);
  const pxPerMin = fit ? fitZoomPxPerMinute() : (s?.zoom_hour_height_px ?? 72) / 60;
  document.documentElement.style.setProperty('--px-per-minute', pxPerMin);
}

function initKeyboard() {
  const savedShortcuts = loadKeyboardShortcuts();
  const shortcuts = Object.keys(savedShortcuts).length > 0
    ? savedShortcuts
    : (getSettings('keyboard_shortcuts'));
  // Register core interaction zones before extensions load
  // Note: 'global' is NOT a registered zone — it's a special token in zoneMatches.
  // Registering it would make focusin set activeZone to 'global' (matching documentElement),
  // which breaks non-global actions since 'mainView' doesn't match activeZone 'global'.
  // mainView = anywhere inside the calendar grid (covers day/week/nday/month/year views)
  keyboard.registerZone('mainView', () => document.getElementById('calendar-container'));
  keyboard.registerZone('sidebar', () => document.getElementById('calendar-panel'));
  keyboard.registerZone('sidebar/calendarList', () => document.querySelector('.calendar-list-wrapper'));
  keyboard.registerZone('sidebar/searchPanel', () => document.querySelector('.search-panel-wrapper'));
  keyboard.init(shortcuts);
}

function initUI() {
  const headerBar = createHeaderBar(document.getElementById('header-bar'), {
    onViewChange: () => doRenderView(),
    onNavigate: () => doRenderView(),
    onToggleSidebar: toggleSidebar,
  });
  setHeaderBar(headerBar);
  setHeaderBarForExtensions(headerBar);
  createCalendarPanel(document.getElementById('calendar-panel'), () => refreshView());
}

// ── Init ──────────────────────────────────────────────────────────────────────

async function init() {
  captureGlobalErrors();
  initPlatform();

  // Cordova: wait for plugin filesystem cache to populate before any storage access.
  // Undefined on Electron/Browser — `await undefined` is a no-op.
  if (window.__cordovaReady) await window.__cordovaReady;

  const data = await loadData();
  initState(data);
  initKeyboard();

  setReloadFunction(reloadAndRefresh);
  await loadAllExtensions();
  checkShortcutCollisions();
  startWatching();
  setupBusLogging(bus);

  initUI();
  initBusHandlers();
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
