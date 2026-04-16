import { storage } from './storage.js';
import { state } from './state.js';
import { keyboard } from './keyboard.js';
import { bus } from './util/event-bus.js';
import { createHeaderBar } from './components/header-bar.js';
import { createGroupPanel } from './components/group-panel.js';
import { createSearchPanel } from './components/search-panel.js';
import { showEventDialog } from './components/event-dialog.js';
import { closeContextMenu } from './components/context-menu.js';
import { selectEvent } from './core/selection.js';
import { renderView, refreshView, setHeaderBar } from './core/view-manager.js';
import { initContextMenu } from './core/context-menu-handler.js';
import { loadExtension, setHeaderBarForExtensions, setReloadFunction } from './core/extensions.js';

// Action modules
import { register as registerNavigation } from './actions/navigation.js';
import { register as registerEventActions } from './actions/event-actions.js';
import { register as registerQuickEdit } from './actions/quick-edit.js';
import { register as registerUIActions } from './actions/ui-actions.js';

// Built-in extensions
import * as undoExt from './extensions/undo.js';
import * as commandPaletteExt from './extensions/command-palette.js';
import * as templatesExt from './extensions/templates.js';

let headerBar = null;
let groupPanel = null;
let searchPanel = null;

// ── Shared helpers passed to modules ──

async function reloadAndRefresh() {
  const data = await storage.load();
  state.batchSet({
    events: data.events,
    groups: data.groups,
    settings: data.settings,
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

// ── View callbacks (passed to view-manager) ──

const viewCallbacks = {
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
  onFreeScrollNavigate: () => doRenderView(),
  _reloadAndRefresh: reloadAndRefresh,
};

// ── Init ──

async function init() {
  await storage.init();

  const data = await storage.load();
  const s = data.settings;
  const restoredView = s.save_last_view && s.last_view ? s.last_view : (s.default_view || 'week');
  const restoredDate = s.save_last_view && s.last_date ? new Date(s.last_date) : new Date();

  state.batchSet({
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

  // Deps shared with action modules
  const deps = {
    reloadAndRefresh,
    renderView: doRenderView,
    toggleSidebar,
    getSearchPanel: () => searchPanel,
  };

  // Register all actions
  registerNavigation(keyboard, deps);
  registerEventActions(keyboard, deps);
  registerQuickEdit(keyboard, deps);
  registerUIActions(keyboard, deps);

  keyboard.init(data.settings.keyboard_shortcuts || {});

  // Load built-in extensions (before header bar so they can register widgets)
  setReloadFunction(reloadAndRefresh);
  loadExtension(undoExt);
  loadExtension(commandPaletteExt);
  loadExtension(templatesExt);

  // Header bar
  headerBar = createHeaderBar(document.getElementById('header-bar'), {
    onViewChange: () => doRenderView(),
    onNavigate: () => doRenderView(),
    onToggleSidebar: toggleSidebar,
  });
  setHeaderBar(headerBar);
  // Give extensions access to the header instance for widget injection
  setHeaderBarForExtensions(headerBar);

  // Search panel
  const sidebarEl = document.getElementById('group-panel');
  searchPanel = createSearchPanel(sidebarEl, {
    onEventClick: (event) => {
      selectEvent(event.id);
      state.set('currentDate', new Date(event.start));
      doRenderView();
      showEventDialog(event, {}, () => reloadAndRefresh());
    },
  });

  // Group panel
  groupPanel = createGroupPanel(sidebarEl, () => {
    refreshView();
  });

  // Context menu
  initContextMenu(document.getElementById('calendar-container'), reloadAndRefresh);

  // Sync banner
  initSyncBanner();

  // Listen for selection restore requests from view-manager
  bus.on('selection:restore', () => {
    const selId = state.get('selectedEventId');
    if (selId) selectEvent(selId);
  });

  // Soft-undo navigation events emitted by the undo extension
  bus.on('softUndo:navigate', ({ date, view }) => {
    state.set('currentDate', date);
    state.set('currentView', view);
    doRenderView();
  });
  bus.on('softUndo:select', ({ id }) => {
    selectEvent(id);
  });

  // Command palette navigate event
  bus.on('palette:navigate', ({ date }) => {
    state.set('currentDate', date);
    doRenderView();
  });

  // Extension data reload (e.g. after undo/redo)
  bus.on('data:reload', () => reloadAndRefresh());

  // Initial render
  doRenderView();

  // Subscribe to data changes
  state.subscribe('events', () => {
    refreshView();
    searchPanel?.update();
  });
  state.subscribe('groups', () => {
    groupPanel.update();
    refreshView();
  });

  // Persist last view/date when save_last_view is enabled
  function persistLastView() {
    const settings = state.get('settings');
    if (!settings?.save_last_view) return;
    const updated = {
      ...settings,
      last_view: state.get('currentView'),
      last_date: state.get('currentDate')?.toISOString(),
    };
    state.set('settings', updated);
    storage.saveSettings(updated);
  }
  state.subscribe('currentView', persistLastView);
  state.subscribe('currentDate', persistLastView);
}

function initSyncBanner() {
  const banner = document.getElementById('sync-banner');
  const refreshBtn = document.getElementById('sync-refresh-btn');
  const dismissBtn = document.getElementById('sync-dismiss-btn');

  storage.onExternalChange(() => {
    banner.classList.remove('hidden');
  });

  refreshBtn.addEventListener('click', async () => {
    banner.classList.add('hidden');
    await reloadAndRefresh();
    doRenderView();
  });

  dismissBtn.addEventListener('click', () => {
    banner.classList.add('hidden');
  });
}

// Start the app
init().catch(err => {
  console.error('Failed to initialize calendar app:', err);
  document.body.innerHTML = `<div style="padding:40px;color:#ef4444;">
    <h1>Failed to start</h1>
    <pre>${err.message}\n${err.stack}</pre>
  </div>`;
});
