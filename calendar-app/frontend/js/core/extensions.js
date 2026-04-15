/**
 * Extension API.
 *
 * Provides a stable surface for extensions to interact with the calendar.
 * Extensions call activate(calendar) where `calendar` is this API object.
 *
 * Example extension:
 *   export function activate(calendar) {
 *     calendar.registerAction('myExt.doThing', {
 *       name: 'Do Thing', category: 'My Extension',
 *       defaults: ['Ctrl+Shift+T'],
 *       handler: () => { ... },
 *     });
 *     calendar.on('event:created', ({ event }) => { ... });
 *     calendar.addContextMenuItem('event', { label: 'My Action', action: (event) => { ... } });
 *   }
 */

import { bus } from '../util/event-bus.js';
import { state } from '../state.js';
import { keyboard } from '../keyboard.js';
import { addContextMenuItem } from './context-menu-handler.js';
import { registerView } from './view-manager.js';

const loadedExtensions = [];

export function createExtensionAPI() {
  return {
    // Event bus
    on: (event, cb) => bus.on(event, cb),
    off: (event, cb) => bus.off(event, cb),
    emit: (event, data) => bus.emit(event, data),

    // State (read-only for extensions)
    getState: (key) => state.get(key),
    subscribe: (key, cb) => state.subscribe(key, cb),

    // Keyboard actions
    registerAction: (id, opts) => keyboard.registerAction(id, opts),

    // Views
    registerView: (id, factory) => registerView(id, factory),

    // Context menu
    addContextMenuItem: (context, item) => addContextMenuItem(context, item),
  };
}

export function loadExtension(extensionModule) {
  const api = createExtensionAPI();
  if (typeof extensionModule.activate === 'function') {
    extensionModule.activate(api);
    loadedExtensions.push(extensionModule);
  }
}

export function getLoadedExtensions() {
  return [...loadedExtensions];
}
