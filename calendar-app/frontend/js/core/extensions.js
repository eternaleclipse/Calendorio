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
 *
 *   group:created    { group }
 *   group:willUpdate { id, before }
 *   group:updated    { group, before }
 *   group:willDelete { group }
 *   group:deleted    { groupId, group }
 *   group:restored   { group }
 *
 * UI events (from modal.js):
 *   popup:created    { element, title }
 *   popup:closed     { element, title }
 *
 * App lifecycle:
 *   data:reload      — request a data reload (triggers reloadAndRefresh)
 *   data:reloaded    — fired after reloadAndRefresh completes
 *   navigate         { date }  — navigate the calendar to a date
 *
 * Internal:
 *   selection:restore
 *   contextMenu:opening  { context, event|slotInfo, items }
 *   softUndo:navigate    { date, view }
 *   softUndo:select      { id }
 *   palette:navigate     { date }
 *
 * ## Event block decorators
 *   Register via calendar.addEventBlockDecorator(fn).
 *   fn(element, event, { color }) — called after each event block is built.
 *   Use this to add CSS classes or modify the element based on extra_data.
 *
 * ## Example extension
 *
 *   export function activate(calendar) {
 *     calendar.registerAction('myExt.doThing', {
 *       name: 'Do Thing', category: 'My Extension',
 *       defaults: ['Ctrl+Shift+T'],
 *       handler: () => calendar.showToast('Did the thing!'),
 *     });
 *     calendar.on('event:created', ({ event }) => {
 *       console.log('New event:', event.title);
 *     });
 *     calendar.addEventBlockDecorator((el, event) => {
 *       if (event.extra_data?.my_ext?.highlight) el.classList.add('my-highlight');
 *     });
 *   }
 */

import { bus } from '../util/event-bus.js';
import { get as stateGet, subscribe as stateSubscribe } from '../state.js';
import { registerAction, getActionsByCategory } from '../keyboard.js';
import { addEvent, updateEvent, deleteEvent, addGroup, updateGroup, deleteGroup, readDataFile, writeDataFile, startWatching, onExternalChange, removeExternalChangeListener } from '../storage.js';
import { showToast } from '../util/toast.js';
import { addContextMenuItem } from './context-menu-handler.js';
import { registerView } from './view-manager.js';
import { addEventBlockDecorator } from '../components/event-block.js';

const loadedExtensions = [];
const headerWidgets = [];
let headerBarInstance = null;
let reloadFn = null;

export function setReloadFunction(fn) {
  reloadFn = fn;
}

export function createExtensionAPI() {
  return {
    // ── Event bus ──
    on:   (event, cb) => bus.on(event, cb),
    off:  (event, cb) => bus.off(event, cb),
    emit: (event, data) => bus.emit(event, data),

    // ── State ──
    getState:  (key) => stateGet(key),
    subscribe: (key, cb) => stateSubscribe(key, cb),

    // ── Keyboard ──
    registerAction: (id, opts) => registerAction(id, opts),
    getActions: () => getActionsByCategory(),

    // ── Views ──
    registerView: (id, factory) => registerView(id, factory),

    // ── Context menu ──
    addContextMenuItem: (context, item) => addContextMenuItem(context, item),

    // ── Data mutations ──
    reloadData: () => reloadFn?.(),
    addEvent:   (overrides) => addEvent(overrides),
    updateEvent: (id, changes) => updateEvent(id, changes),
    deleteEvent: (id) => deleteEvent(id),
    addGroup:   (overrides) => addGroup(overrides),
    updateGroup: (id, changes) => updateGroup(id, changes),
    deleteGroup: (id) => deleteGroup(id),

    // ── Extension file storage ──
    readDataFile:  (relativePath) => readDataFile(relativePath),
    writeDataFile: (relativePath, data) => writeDataFile(relativePath, data),

    // ── External change / file watching (#1 refresh_watcher) ──
    startWatching: () => startWatching(),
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

    // ── Header widgets ──
    addHeaderWidget: (opts) => {
      headerWidgets.push(opts);
      if (headerBarInstance) headerBarInstance.addWidget(opts);
    },

    // ── Sidebar panels ──
    /**
     * Insert an element at the top of the sidebar (#group-panel).
     * Call from within activate() — the sidebar exists by the time extensions load.
     * @param {HTMLElement} element
     */
    registerSidebarPanel: (element) => {
      const sidebar = document.getElementById('group-panel');
      if (sidebar) sidebar.prepend(element);
    },

    // ── Event block decorators (#2 event_modifiers) ──
    /**
     * Register a decorator called after each event block element is built.
     * @param {function(HTMLElement, Object, {color: string}): void} fn
     */
    addEventBlockDecorator: (fn) => addEventBlockDecorator(fn),
  };
}

export function setHeaderBarForExtensions(instance) {
  headerBarInstance = instance;
  for (const opts of headerWidgets) {
    instance.addWidget?.(opts);
  }
}

export function loadExtension(extensionModule, entryName = '') {
  const api = createExtensionAPI();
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

export function getLoadedExtensions() {
  return [...loadedExtensions];
}
