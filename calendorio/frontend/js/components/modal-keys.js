/**
 * Modal key handler registry.
 *
 * Provides the same pattern as keyboard.js (registered handlers dispatched
 * by key combo) but scoped to a single modal instance. Handlers are checked
 * in registration order; first one that doesn't return false wins.
 *
 * The dispatch owns preventDefault — it calls it AFTER a handler consumes
 * the event. If no handler consumes, the browser handles the key normally
 * (typing, cursor movement, native Tab, etc.).
 */

import { eventToCombo } from '../keyboard.js';
import { createLogger } from '../util/logger.js';

const logModalKeys = createLogger('modal-keys');

/**
 * @param {HTMLElement} el
 * @returns {boolean} true if el is an interactive form element (input, textarea, select, button)
 */
export function isEditableTarget(el) {
  const tag = el?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON';
}

/**
 * Create a modal key handler registry.
 *
 * @returns {{ on, dispatch }}
 *   on(key, handler) — register a handler for a key combo string
 *     key: combo string ('Escape', 'Enter', 'Ctrl+f', 'Shift+ArrowUp')
 *          or '*' to match any combo (checked when no specific handler consumed the event)
 *     handler(e, ctx): return false to pass to next handler; anything else = consumed
 *
 *   dispatch(e, ctx) — run the handler chain for a keyboard event
 *     ctx: { modal, body, searchInput, tabBar, tryClose, opts }
 */
export function createModalKeys() {
  const handlers = [];

  function on(key, handler) {
    handlers.push({ key, handler });
  }

  function dispatch(e, ctx) {
    const combo = eventToCombo(e);
    if (!combo) return false;

    for (const h of handlers) {
      if (h.key !== combo && h.key !== '*') continue;
      if (h.handler(e, ctx) !== false) {
        e.preventDefault();
        logModalKeys.debug(`"${combo}" consumed by "${h.key}" handler`);
        return true;
      }
    }
    logModalKeys.debug(`"${combo}" — no handler consumed`);
    return false;
  }

  return { on, dispatch };
}
