import { init as storageInit, load, loadKeyboardShortcuts, saveSettings, startWatching } from './storage.js';
import { batchSet, get, set, subscribe } from './state.js';
import * as keyboard from './keyboard.js';
import { bus } from './util/event-bus.js';
import { showToast } from './util/toast.js';
import { log, initLogger, setupBusLogging, captureGlobalErrors } from './util/logger.js';
import { APP_VERSION } from './consts.js';
import { createHeaderBar } from './components/header-bar.js';
import { createGroupPanel } from './components/group-panel.js';
import { renderView, refreshView, setHeaderBar } from './core/view-manager.js';
import { initContextMenu } from './core/context-menu-handler.js';
import { selectEvent } from './core/selection.js';
import { loadExtension, setHeaderBarForExtensions, setReloadFunction } from './core/extensions.js';
import { createViewCallbacks } from './core/view-callbacks.js';

// Action modules
import { register as registerNavigation } from './actions/navigation.js';
import { register as registerEventActions } from './actions/event-actions.js';
import { register as registerQuickEdit } from './actions/quick-edit.js';
import { register as registerUIActions } from './actions/ui-actions.js';

// ── Shared helpers ────────────────────────────────────────────────────────────

async function reloadAndRefresh() {
  const data = await load();
  batchSet({
    events: data.events,
    groups: data.groups,
    settings: data.settings,
    deletedEvents: data.deletedEvents,
    deletedGroups: data.deletedGroups,
  });
  bus.emit('data:reloaded', {
    events: data.events,
    groups: data.groups,
    settings: data.settings,
    deletedEvents: data.deletedEvents,
    deletedGroups: data.deletedGroups,
  });
}

function doRenderView() {
  renderView(viewCallbacks);
}

function toggleSidebar() {
  const sidebar = document.getElementById('group-panel');
  if (window.innerWidth <= 768) {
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

// ── Init ──────────────────────────────────────────────────────────────────────

async function init() {
  // Capture global errors as early as possible
  captureGlobalErrors();

  // Set platform class on <html> for platform-specific CSS
  const platform = window.storageBackend?.getPlatform?.() ?? 'unknown';
  document.documentElement.dataset.platform = platform;

  await storageInit();

  const data = await load();
  const s = data.settings;

  // Initialize logger from settings (preload already started writing to the log file,
  // this sets the correct level for the renderer side)
  initLogger(s);
  log.info(`Calendorio v${APP_VERSION} starting — platform: ${platform}`);
  log.info(`Data loaded: ${data.events.length} events, ${data.groups.length} groups`);

  const restoredView = s.save_last_view && s.last_view ? s.last_view : (s.default_view || 'week');
  const restoredDate = s.save_last_date && s.last_date ? new Date(s.last_date) : new Date();

  batchSet({
    events: data.events,
    groups: data.groups,
    settings: s,
    deletedEvents: data.deletedEvents,
    deletedGroups: data.deletedGroups,
    currentView: restoredView,
    currentDate: restoredDate,
    selectedEventId: null,
    ndayCount: s.nday_count || 3,
  });

  // The search_panel extension emits 'searchPanel:mounted' with the panel reference
  // so keyboard shortcuts registered in ui-actions.js can call focus() etc.
  let _searchPanel = null;
  bus.on('searchPanel:mounted', ({ panel }) => { _searchPanel = panel; });

  const deps = {
    reloadAndRefresh,
    renderView: doRenderView,
    toggleSidebar,
    getSearchPanel: () => _searchPanel,
  };

  registerNavigation(keyboard, deps);
  registerEventActions(keyboard, deps);
  registerQuickEdit(keyboard, deps);
  registerUIActions(keyboard, deps);

  // Load keyboard shortcuts from dedicated file, fall back to settings for backward compat
  const savedShortcuts = loadKeyboardShortcuts();
  const shortcuts = Object.keys(savedShortcuts).length > 0
    ? savedShortcuts
    : (data.settings.keyboard_shortcuts || {});
  keyboard.init(shortcuts);

  // Load extensions (must run before header bar so extensions can register widgets)
  setReloadFunction(reloadAndRefresh);
  await loadAllExtensions();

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

  // Group panel (search panel is prepended by search_panel extension above this)
  const sidebarEl = document.getElementById('group-panel');
  createGroupPanel(sidebarEl, () => refreshView());

  // Context menu
  initContextMenu(document.getElementById('calendar-container'), reloadAndRefresh);

  // ── Bus event handlers ────────────────────────────────────────────────────

  bus.on('selection:restore', () => {
    const selId = get('selectedEventId');
    if (selId) selectEvent(selId);
  });

  bus.on('softUndo:navigate', ({ date, view }) => {
    set('currentDate', date);
    set('currentView', view);
    doRenderView();
  });

  bus.on('softUndo:select', ({ id }) => {
    selectEvent(id);
  });

  // Command palette / search panel navigation
  bus.on('palette:navigate', ({ date }) => {
    set('currentDate', date);
    doRenderView();
  });

  bus.on('navigate', ({ date }) => {
    set('currentDate', date);
    doRenderView();
  });

  // External data reload request (e.g. from undo extension)
  bus.on('data:reload', () => reloadAndRefresh());

  // Automatically refresh when events/groups change (loads from disk to ensure consistency)
  bus.on('event:created', () => reloadAndRefresh());
  bus.on('event:updated', () => reloadAndRefresh());
  bus.on('event:deleted', () => reloadAndRefresh());
  bus.on('group:created', () => reloadAndRefresh());
  bus.on('group:updated', () => reloadAndRefresh());
  bus.on('group:deleted', () => reloadAndRefresh());

  // refresh_watcher extension emits this after user clicks Refresh
  bus.on('navigate:refresh', () => doRenderView());

  // ── Initial render ────────────────────────────────────────────────────────

  doRenderView();

  // ── Reactive subscriptions ────────────────────────────────────────────────

  subscribe('events', () => refreshView());
  subscribe('groups', () => {
    // group panel re-renders itself via its own subscription; just refresh calendar
    refreshView();
  });

  // Persist last view when save_last_view is enabled
  subscribe('currentView', () => {
    const settings = get('settings');
    if (!settings?.save_last_view) return;
    const updated = { ...settings, last_view: get('currentView') };
    set('settings', updated);
    saveSettings(updated);
  });

  // Persist last date when save_last_date is enabled
  subscribe('currentDate', () => {
    const settings = get('settings');
    if (!settings?.save_last_date) return;
    const updated = { ...settings, last_date: get('currentDate')?.toISOString() };
    set('settings', updated);
    saveSettings(updated);
  });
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
