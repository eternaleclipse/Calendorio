/**
 * Extension API.
 *
 * Extensions are ES modules with an `activate(calendar)` export.
 * `calendar` is this API object — a stable surface that won't break between updates.
 *
 * ## Available hooks (bus events extensions can listen to)
 *
 * Data events (from storage ops):
 *   event:created    { event }
 *   event:willUpdate { id, before }   — before write; `before` is the old event data
 *   event:updated    { event, before }
 *   event:willDelete { event }        — before write; full event data
 *   event:deleted    { eventId, event }
 *   event:restored   { event }
 *   event:beforeCopy { source, copyData } — fires from stripMeta() during copy/paste,
 *                                           templates, copy-to-day, etc. Listeners
 *                                           may mutate `copyData` to sanitize fields
 *                                           they own (e.g. strip completion state).
 *
 *   calendar:created    { calendar }
 *   calendar:willUpdate { id, before }
 *   calendar:updated    { calendar, before }
 *   calendar:willDelete { calendar }
 *   calendar:deleted    { calendarId, calendar }
 *   calendar:restored   { calendar }
 *   calendar:visibilityChanged { id, visible, descendants, before }
 *
 * UI events:
 *   popup:created    { element, title }          — from modal.js
 *   popup:closed     { element, title }          — from modal.js
 *   selection:changed { selectedId, multiSelectedIds }
 *   view:rendered    { viewType, container }
 *
 * Event dialog hooks:
 *   eventDialog:buildFields    { event, formData, isNew, fields }  — push { id, after, element } to add fields
 *   eventDialog:buildToggles   { event, formData, isNew, group }   — contribute a checkbox into the toggles section; append a row to `group` (use buildCheckboxWithHint for the unified label-plus-shortcut style)
 *   eventDialog:opened         { event, modal, formData, isNew }
 *   eventDialog:saving         { event, changes, modal, formData, isNew, cancelled }  — set cancelled=true to abort
 *   eventDialog:hamburger      { event, items, closeDialog }      — push items to add menu entries
 *   eventDialog:calendarChanged { modal, formData, calendarId }   — when user changes the calendar
 *
 * Calendar dialog hooks:
 *   calendarDialog:buildFields  { calendar, fields }             — push { id, after, element } to add fields
 *   calendarDialog:opened       { calendar, modal }              — after the dialog is built; install dialog-internal key handlers here
 *   calendarDialog:saving       { calendar, changes }            — write extension values into changes
 *
 * Context menu:
 *   contextMenu:opening  { context, items, ... }
 *     context='event': { event, recurrenceDate, recurrenceIndex, items }
 *     context='slot':  { slotInfo, items }
 *     context='day':   { day, items }
 *     context='week':  { weekStart, items }
 *     context='trash': { event, items }
 *
 * Commands (emit these to trigger app actions):
 *   data:reload        — request a data reload (triggers reloadAndRefresh)
 *   navigate           { date, view? }         — navigate to a date, optionally switching view
 *   navigate:refresh   — re-render the current view without reloading data
 *   viewChange         { view, ndayCount? }    — switch to a different view type
 *   settings:update    { ...settings }         — persist changed settings
 *   drag:drop          { event, ... }          — notify that an event was drag-dropped
 *   search:registerScope { key, label, hoverText?, defaultOn?, shortcuts?, filter? }
 *     — register an additional search scope. `filter: (event, active) => boolean`,
 *       when provided, is called for every candidate; `active` is the scope's
 *       current checked state. Use `!active || predicate` for "filter when ON"
 *       (e.g. is_goal scope), or `active || predicate` for "filter when OFF"
 *       (e.g. storage scope).
 *
 * App lifecycle (fired by the app):
 *   data:reloaded    — fired after reloadAndRefresh completes
 *
 * ## Event block decorators
 *   Register via calendar.addEventBlockDecorator(fn).
 *   fn(element, event, { color }) — called after each event block is built.
 *   Use this to add CSS classes or modify the element based on extra_data.
 *
 * ## Example extension
 *
 *   export function activate(calendar) {
 *     const log = calendar.createLogger('myExt');
 *     calendar.registerAction('myExt.doThing', {
 *       name: 'Do Thing', category: 'My Extension',
 *       defaults: ['Ctrl+Shift+t'],
 *       handler: () => calendar.showToast('Did the thing!'),
 *     });
 *     const off = calendar.on('event:created', ({ event }) => {
 *       log.info('New event:', event.title);
 *     });
 *     // off() to unsubscribe
 *     calendar.addEventBlockDecorator((el, event) => {
 *       if (event.extra_data?.my_ext?.highlight) el.classList.add('my-highlight');
 *     });
 *   }
 */

import { bus } from '../util/event-bus.js';
import { get as stateGet, set as stateSet, getSettings as stateGetSettings, getExpandedEvents as stateGetExpandedEvents, subscribe as stateSubscribe } from '../state.js';
import { registerAction, getActionsByCategory, fireAction, getShortcuts, getCollisions, setExclusiveKeyHandler, pushKeyInterceptor, eventToCombo, startCapture, registerZone, getZones, addActionZone } from '../keyboard.js';
import { addEvent, updateEvent, deleteEvent, restoreEvent, permanentlyDeleteEvent, addCalendar, updateCalendar, deleteCalendar, restoreCalendar, applyCalendarVisibilitySnapshot, applyCalendarSortOrder, readDataFile, writeDataFile, onExternalChange, removeExternalChangeListener, saveSettings } from '../storage.js';
import { showToast, showErrorToast } from '../util/toast.js';
import { registerView } from './view-manager.js';
import { addEventBlockDecorator } from '../components/event-block.js';
import { selectEvent, selectEvents, getSelectedEvent, getVisibleEventsSorted, selectNextEvent, selectPrevEvent, getMultiSelectedIds, getInitialEvent } from './selection.js';
import { showEventDialog } from '../components/event-dialog.js';
import { showContextMenu, closeContextMenu, isContextMenuOpen } from '../components/context-menu.js';
import { showPanel, hidePanel, togglePanel, isPanelOpen } from '../util/panels.js';
import { createLogger } from '../util/logger.js';

const log = createLogger('extensions');
const loadedExtensions = [];
const headerWidgets = [];
const extensionSettingsRegistry = new Map(); // extensionName -> { displayName, fields }
const zoneEventProviders = new Map(); // zone -> () => sortedEvents[]
let headerBarInstance = null;
let reloadFn = null;

/** CSS link load timeout — prevents a broken CSS file from blocking startup. */
const CSS_LOAD_TIMEOUT_MS = 5000;

/**
 * Inject extension CSS from a cssUrl provided by the loader.
 * Loads the stylesheet as a <link> tag and waits for it.
 *
 * @param {string} entry - extension entry name (used for data-extension attribute)
 * @param {string} cssUrl - resolved URL to the extension's style.css
 */
async function injectExtensionCSS(entry, cssUrl) {
  if (!cssUrl) return;

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = cssUrl;
  link.dataset.extension = entry;
  document.head.appendChild(link);

  await new Promise(resolve => {
    const timeout = setTimeout(() => {
      log.warn(`Extension "${entry}": CSS timed out after ${CSS_LOAD_TIMEOUT_MS}ms`);
      resolve();
    }, CSS_LOAD_TIMEOUT_MS);
    link.addEventListener('load', () => { clearTimeout(timeout); resolve(); });
    link.addEventListener('error', () => {
      clearTimeout(timeout);
      log.warn(`Extension "${entry}": failed to load CSS`);
      resolve();
    });
  });
}

export function setReloadFunction(fn) {
  reloadFn = fn;
}

export function createExtensionAPI(extensionName = '') {
  return {
    // ── Event bus ──
    /** Subscribe. Returns an unsubscribe function. */
    on:   (event, cb) => bus.on(event, cb),
    off:  (event, cb) => bus.off(event, cb),
    emit: (event, data) => bus.emit(event, data),

    // ── State ──
    getState:  (key) => stateGet(key),
    getSettings: (key, defaultValue) => stateGetSettings(key, defaultValue),
    subscribe: (key, cb) => stateSubscribe(key, cb),
    getExpandedEvents: (rangeStart, rangeEnd, opts) => stateGetExpandedEvents(rangeStart, rangeEnd, opts),

    // ── Keyboard & Zones ──
    registerAction: (id, opts) => registerAction(id, opts),
    getActions: () => getActionsByCategory(),
    fireAction: (actionId) => fireAction(actionId),
    getShortcuts: (actionId) => getShortcuts(actionId),
    setExclusiveKeyHandler: (fn) => setExclusiveKeyHandler(fn),
    pushKeyInterceptor: (fn) => pushKeyInterceptor(fn),
    eventToCombo: (e) => eventToCombo(e),
    startCapture: (cb) => startCapture(cb),
    registerZone: (name, getElement) => registerZone(name, getElement),
    getZones: () => getZones(),
    setActiveZone: (zone) => stateSet('activeZone', zone),
    addActionZone: (actionId, zone) => addActionZone(actionId, zone),

    // ── Views ──
    registerView: (id, factory) => registerView(id, factory),

    // ── Selection ──
    selectEvent: (id, opts) => selectEvent(id, opts),
    selectEvents: (ids, opts) => selectEvents(ids, opts),
    getSelectedEvent: () => getSelectedEvent(),
    getVisibleEventsSorted: (zone = stateGet('activeZone')) => {
      if (zone && zoneEventProviders.has(zone)) return zoneEventProviders.get(zone)();
      return getVisibleEventsSorted();
    },
    registerEventProvider: (zone, fn) => { zoneEventProviders.set(zone, fn); },
    selectNextEvent: (opts) => selectNextEvent(opts),
    selectPrevEvent: (opts) => selectPrevEvent(opts),
    getMultiSelectedIds: () => getMultiSelectedIds(),
    getInitialEvent: (direction) => getInitialEvent(direction),

    /**
     * Iterate over all multi-selected events, applying an async operation to each.
     * Automatically wraps in an undo group when 2+ events are selected.
     * Does NOT reload data — caller should call reloadData() after.
     *
     * @param {function(Object): Promise<void>} fn - operation to apply to each event
     * @param {string} [undoDescription] - description for the undo group
     */
    forEachSelected: async (fn, undoDescription) => {
      const ids = [...getMultiSelectedIds()];
      if (ids.length === 0) return;
      const events = stateGet('events') || [];
      const useUndoGroup = ids.length > 1;
      if (useUndoGroup) bus.emit('undoGroup:begin', { description: undoDescription || `Edit ${ids.length} events` });
      try {
        for (const id of ids) {
          const event = events.find(e => e.id === id);
          if (event) await fn(event);
        }
      } finally {
        if (useUndoGroup) bus.emit('undoGroup:end', {});
      }
    },

    // ── Event dialog ──
    showEventDialog: (event, overrides, onSave) => showEventDialog(event, overrides, onSave),

    // ── Context menu ──
    showContextMenu: (x, y, items, opts) => showContextMenu(x, y, items, opts),
    closeContextMenu: () => closeContextMenu(),
    isContextMenuOpen: () => isContextMenuOpen(),

    // ── Data mutations ──
    reloadData: () => reloadFn?.(),
    addEvent:    (overrides) => addEvent(overrides),
    updateEvent: (id, changes) => updateEvent(id, changes),
    deleteEvent: (id) => deleteEvent(id),
    restoreEvent: (id) => restoreEvent(id),
    permanentlyDeleteEvent: (id) => permanentlyDeleteEvent(id),
    addCalendar:    (overrides) => addCalendar(overrides),
    updateCalendar: (id, changes) => updateCalendar(id, changes),
    deleteCalendar: (id) => deleteCalendar(id),
    restoreCalendar: (id) => restoreCalendar(id),
    applyCalendarVisibilitySnapshot: (visibleIds, hiddenIds) => applyCalendarVisibilitySnapshot(visibleIds, hiddenIds),
    applyCalendarSortOrder: (snapshot) => applyCalendarSortOrder(snapshot),

    /**
     * Safely merge data into event.extra_data under a namespace.
     * Avoids the spread-and-clobber footgun.
     *
     *   calendar.updateEventExtData(id, 'my_ext', { urgent: true });
     *   // equivalent to: updateEvent(id, { extra_data: { ...existing, my_ext: { ...existing.my_ext, ...data } } })
     */
    updateEventExtData: async (id, namespace, data) => {
      const events = stateGet('events') || [];
      const event = events.find(e => e.id === id);
      const existing = event?.extra_data ?? {};
      const merged = {
        ...existing,
        [namespace]: { ...(existing[namespace] ?? {}), ...data },
      };
      return updateEvent(id, { extra_data: merged });
    },

    // ── Extension file storage ──
    readDataFile:  (relativePath) => readDataFile(relativePath),
    writeDataFile: (relativePath, data) => writeDataFile(relativePath, data),

    // ── External change / file watching ──
    onExternalChange: (cb) => onExternalChange(cb),
    removeExternalChangeListener: (cb) => removeExternalChangeListener(cb),

    // ── Platform ──
    getPlatform: () => window.storageBackend?.getPlatform?.() ?? 'unknown',

    // ── Undo batching ──
    /**
     * Begin an undo group — all event mutations until endUndoGroup() are
     * recorded as a single undoable step.
     * @param {string} description - shown in the undo toast
     */
    beginUndoGroup: (description) => bus.emit('undoGroup:begin', { description }),
    /** Finish the current undo group. */
    endUndoGroup: () => bus.emit('undoGroup:end', {}),

    // ── Notifications ──
    showToast: (message, opts) => showToast(message, opts),
    showErrorToast: (message, err) => showErrorToast(message, err),

    // ── Header widgets ──
    addHeaderWidget: (opts) => {
      headerWidgets.push(opts);
      if (headerBarInstance) headerBarInstance.addWidget(opts);
    },

    // ── Sidebar panels ──
    /**
     * Insert an element at the top of the sidebar (#calendar-panel).
     * Call from within activate() — the sidebar exists by the time extensions load.
     * @param {HTMLElement} element
     */
    registerSidebarPanel: (element) => {
      const sidebar = document.getElementById('calendar-panel');
      if (sidebar) sidebar.prepend(element);
    },

    // ── Right panel ──
    /**
     * Append an element to the right panel (#right-panel).
     * Call from within activate() — the panel exists by the time extensions load.
     * @param {HTMLElement} element
     */
    registerRightPanel: (element) => {
      const panel = document.getElementById('right-panel');
      if (panel) panel.appendChild(element);
    },

    /** Show the right panel (remove collapsed / add open on mobile). */
    showRightPanel: () => showPanel('right-panel'),

    /** Hide the right panel. */
    hideRightPanel: () => hidePanel('right-panel'),

    /** Toggle the right panel visibility. */
    toggleRightPanel: () => togglePanel('right-panel'),

    /** Check if the right panel is currently visible. */
    isRightPanelOpen: () => isPanelOpen('right-panel'),

    // ── Event block decorators (#2 event_modifiers) ──
    /**
     * Register a decorator called after each event block element is built.
     * @param {function(HTMLElement, Object, {color: string}): void} fn
     */
    addEventBlockDecorator: (fn) => addEventBlockDecorator(fn),

    // ── Logging ──
    /**
     * Create a logger scoped to an extension name.
     * Returns { info, warn, error, debug } — each writes to the log file + console.
     * @param {string} name - Extension/module name shown in log lines
     */
    createLogger: (name) => createLogger(name),

    // ── Extension settings ──
    /**
     * Read a setting scoped to this extension's namespace.
     * Stored at settings.extensions[extensionName][key].
     */
    getExtensionSetting: (key, defaultValue) => {
      const settings = stateGetSettings();
      return settings?.extensions?.[extensionName]?.[key] ?? defaultValue;
    },

    /**
     * Write a setting scoped to this extension's namespace. Saves immediately.
     */
    setExtensionSetting: async (key, value) => {
      const settings = { ...stateGetSettings() };
      if (!settings.extensions) settings.extensions = {};
      if (!settings.extensions[extensionName]) settings.extensions[extensionName] = {};
      settings.extensions[extensionName][key] = value;
      stateSet('settings', settings);
      await saveSettings(settings);
    },

    /**
     * Register settings fields to show in the Settings dialog's Extensions tab.
     * @param {string} displayName - Human-readable extension name
     * @param {Array<{key, label, type, options?, min?, max?, default?, suffix?, placeholder?}>} fields
     */
    registerSettings: (displayName, fields) => {
      extensionSettingsRegistry.set(extensionName, { displayName, fields });
    },
  };
}

export function setHeaderBarForExtensions(instance) {
  headerBarInstance = instance;
  for (const opts of headerWidgets) {
    instance.addWidget?.(opts);
  }
}

export function loadExtension(extensionModule, entryName = '') {
  const api = createExtensionAPI(entryName);
  if (typeof extensionModule.activate === 'function') {
    try {
      extensionModule.activate(api);
    } catch (e) {
      console.error('[extensions] Error in activate():', e);
      console.error('[extensions] Stack trace:', e.stack);
      throw e;  // re-throw so loadAllExtensions catches it and shows toast
    }
    loadedExtensions.push({ module: extensionModule, api, name: entryName });
  }
}

/**
 * Dynamically load all extensions from the storage backend.
 */
export async function loadAllExtensions() {
  const extUrls = window.storageBackend?.getExtensionUrls?.() ?? [];
  const loaded = [];
  const failed = [];
  const totalT0 = performance.now();

  for (const { entry, url, cssUrl } of extUrls) {
    const t0 = performance.now();
    try {
      await injectExtensionCSS(entry, cssUrl);
      if (url) {
        const mod = await import(url);
        loadExtension(mod, entry);
      }
      log.debug(`loaded "${entry}" in ${(performance.now() - t0).toFixed(1)}ms`);
      loaded.push(entry);
    } catch (e) {
      log.error(`Extension failed to load: "${entry}" — ${e.message}`);
      if (e.stack) log.error(`Stack: ${e.stack}`);
      failed.push(entry);
    }
  }

  log.info(`Loaded ${loaded.length} extension(s) in ${(performance.now() - totalT0).toFixed(0)}ms: ${loaded.join(', ') || '(none)'}`);
  if (failed.length > 0) {
    log.warn(`Failed extension(s): ${failed.join(', ')}`);
    showToast(
      `Failed to load extension(s): ${failed.join(', ')}. Check the logs for details.`,
      { type: 'warn', duration: 10000 }
    );
  }
}

/**
 * Check for keyboard shortcut collisions and warn the user.
 * Call after all extensions have registered their actions.
 */
export function checkShortcutCollisions() {
  const collisions = getCollisions();
  if (collisions.length === 0) return;
  for (const { combo, actionIds } of collisions) {
    log.warn(`Shortcut collision: "${combo}" is bound to: ${actionIds.join(', ')}`);
  }
  showToast(
    `${collisions.length} shortcut collision(s) detected — check logs or Shift+? to fix`,
    { type: 'warn', duration: 8000 }
  );
}

export function getLoadedExtensions() {
  return [...loadedExtensions];
}

export function getRegisteredExtensionSettings() {
  return new Map(extensionSettingsRegistry);
}
