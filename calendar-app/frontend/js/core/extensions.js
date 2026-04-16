/**
 * Extension API.
 *
 * Extensions are ES modules with an `activate(calendar)` export.
 * `calendar` is this API object — a stable surface that won't break between updates.
 *
 * ## Available hooks (bus events extensions can listen to)
 *
 * Data events (from storage.js):
 *   event:created    { event }
 *   event:willUpdate { id, before }   — before write; `before` is the old event data
 *   event:updated    { event, before }
 *   event:willDelete { event }        — before write; full event data
 *   event:deleted    { eventId, event }
 *   event:restored   { event }
 *
 * UI events (from modal.js):
 *   popup:created    { element, title }
 *   popup:closed     { element, title }
 *
 * Internal:
 *   selection:restore
 *   contextMenu:opening  { context, event|slotInfo, items }
 *
 * ## Example extension
 *
 *   export function activate(calendar) {
 *     calendar.registerAction('myExt.doThing', {
 *       name: 'Do Thing', category: 'My Extension',
 *       defaults: ['Ctrl+Shift+T'],
 *       handler: () => { calendar.showToast('Did the thing!'); },
 *     });
 *     calendar.on('event:created', ({ event }) => {
 *       console.log('New event:', event.title);
 *     });
 *     calendar.addContextMenuItem('event', { label: 'My Action', action: (event) => { ... } });
 *   }
 */

import { bus } from '../util/event-bus.js';
import { state } from '../state.js';
import { keyboard } from '../keyboard.js';
import { storage } from '../storage.js';
import { showToast } from '../util/toast.js';
import { addContextMenuItem } from './context-menu-handler.js';
import { registerView } from './view-manager.js';

const loadedExtensions = [];
const headerWidgets = []; // { left: bool, factory: () => HTMLElement }
let headerBarInstance = null; // set by app.js after header is created
let reloadFn = null;        // set by app.js via setReloadFunction

export function setReloadFunction(fn) {
  reloadFn = fn;
}

export function createExtensionAPI() {
  return {
    // ── Event bus ──
    on:   (event, cb) => bus.on(event, cb),
    off:  (event, cb) => bus.off(event, cb),
    emit: (event, data) => bus.emit(event, data),

    // ── State (read-only for extensions) ──
    getState:  (key) => state.get(key),
    subscribe: (key, cb) => state.subscribe(key, cb),

    // ── Keyboard actions ──
    registerAction: (id, opts) => keyboard.registerAction(id, opts),
    getActions: () => keyboard.getActionsByCategory(),

    // ── Views ──
    registerView: (id, factory) => registerView(id, factory),

    // ── Context menu ──
    addContextMenuItem: (context, item) => addContextMenuItem(context, item),

    // ── Data mutations ──
    /** Reload all data from storage and trigger view refresh. */
    reloadData: () => reloadFn?.(),
    /** Create a new event. Returns the created event. */
    addEvent: (overrides) => storage.addEvent(overrides),
    /** Move an event to the deleted store (soft-delete). */
    deleteEvent: (id) => storage.deleteEvent(id),

    // ── Extension file storage ──
    /**
     * Read a JSON file from the data directory. Returns parsed object or null.
     * @param {string} relativePath
     */
    readDataFile: (relativePath) => storage.readDataFile(relativePath),
    /**
     * Write a JSON object to the data directory atomically.
     * @param {string} relativePath
     * @param {Object} data
     */
    writeDataFile: (relativePath, data) => storage.writeDataFile(relativePath, data),

    // ── Notifications ──
    /**
     * Show a brief toast notification.
     * @param {string} message
     * @param {{ duration?: number, type?: 'info'|'success'|'warn'|'error' }} [opts]
     * @returns {Function} dismiss function
     */
    showToast: (message, opts) => showToast(message, opts),

    // ── Header widgets ──
    /**
     * Add a widget element to the header bar.
     * The factory is called once the header is available.
     * @param {Object} opts
     * @param {function(): HTMLElement} opts.factory - returns the element to add
     * @param {boolean} [opts.left=false] - insert before the view buttons (right side)
     */
    addHeaderWidget: (opts) => {
      headerWidgets.push(opts);
      // If header is already mounted, inject immediately
      if (headerBarInstance) {
        headerBarInstance.addWidget(opts);
      }
    },
  };
}

/**
 * Called by app.js once the header bar is created, so extensions registered
 * before header mount can still inject their widgets.
 */
export function setHeaderBarForExtensions(instance) {
  headerBarInstance = instance;
  for (const opts of headerWidgets) {
    instance.addWidget?.(opts);
  }
}

export function loadExtension(extensionModule) {
  const api = createExtensionAPI();
  if (typeof extensionModule.activate === 'function') {
    extensionModule.activate(api);
    loadedExtensions.push({ module: extensionModule, api });
  }
}

export function getLoadedExtensions() {
  return [...loadedExtensions];
}
