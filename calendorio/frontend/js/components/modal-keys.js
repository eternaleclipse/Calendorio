/**
 * Modal key handler registry.
 *
 * Provides the same pattern as keyboard.js (registered handlers dispatched
 * by key combo) but scoped to a single modal instance. Handlers are checked
 * in registration order; first one that doesn't return false wins.
 *
 * The dispatch owns preventDefault — individual handlers never need to call it.
 * Bare keys in text inputs pass through to the browser; modifier combos and
 * structural keys (Tab, Escape) always dispatch.
 */

import { eventToCombo } from '../keyboard.js';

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

    const inInput = isEditableTarget(document.activeElement);
    const isStructural = e.key === 'Tab' || e.key === 'Escape';
    if (inInput && !isStructural && !e.ctrlKey && !e.metaKey) return false;

    e.preventDefault();

    for (const h of handlers) {
      if (h.key !== combo && h.key !== '*') continue;
      if (h.handler(e, ctx) !== false) return true;
    }
    return false;
  }

  return { on, dispatch };
}
