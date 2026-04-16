/**
 * Keyboard shortcut system.
 *
 * - Actions are registered with an id, metadata, default shortcuts, and handler.
 * - User overrides are loaded from settings and stored as { actionId: [combo, ...] }.
 * - Multiple combos can be assigned to one action (append, not replace).
 * - A combo is a string like "t", "Ctrl+a", "Shift+ArrowDown", "?".
 * - Capture mode: for the shortcuts dialog, captures the next keypress as a combo string.
 */

const actions = new Map();
const comboToActions = new Map(); // combo string -> [action id, ...]
let captureCallback = null;
let enabled = true;

/**
 * Register an action.
 * @param {string} id - e.g. 'nav.today'
 * @param {Object} opts
 * @param {string} opts.name - Human-readable name
 * @param {string} opts.category - Grouping for the settings UI
 * @param {string} [opts.description] - Longer description
 * @param {string[]} opts.defaults - Default key combos
 * @param {Function} opts.handler - Called when the shortcut fires
 */
function registerAction(id, { name, category, description = '', defaults, handler }) {
  actions.set(id, {
    id, name, category, description,
    defaults: [...defaults],
    shortcuts: [...defaults], // will be overridden by user config
    handler,
  });
}

/**
 * Initialize: apply user overrides, build lookup, start listening.
 * @param {Object} savedShortcuts - { actionId: [combo, ...] } from settings
 */
function init(savedShortcuts = {}) {
  // Apply user overrides
  for (const [actionId, combos] of Object.entries(savedShortcuts)) {
    const action = actions.get(actionId);
    if (action && Array.isArray(combos)) {
      action.shortcuts = combos;
    }
  }

  rebuildLookup();
  document.addEventListener('keydown', handleKeyDown, true);
}

function rebuildLookup() {
  comboToActions.clear();
  for (const [id, action] of actions) {
    for (const combo of action.shortcuts) {
      if (!comboToActions.has(combo)) comboToActions.set(combo, []);
      comboToActions.get(combo).push(id);
    }
  }
}

/**
 * Convert a KeyboardEvent to a combo string.
 * Returns null for bare modifier presses.
 */
function eventToCombo(e) {
  const key = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return null;

  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let normalizedKey = key;
  if (normalizedKey === ' ') normalizedKey = 'Space';

  parts.push(normalizedKey);
  return parts.join('+');
}

/**
 * Format a combo string for display.
 */
function formatCombo(combo) {
  return combo
    .replace('ArrowUp', '\u2191')
    .replace('ArrowDown', '\u2193')
    .replace('ArrowLeft', '\u2190')
    .replace('ArrowRight', '\u2192')
    .replace('Escape', 'Esc')
    .replace('Backspace', '\u232B')
    .replace('Delete', 'Del')
    .replace('Space', '\u2423')
    .replace('Ctrl', '\u2303')
    .replace('Shift', '\u21E7')
    .replace('Alt', '\u2325')
    .replace(/\+/g, ' ');
}

function handleKeyDown(e) {
  // Capture mode: for the shortcuts dialog
  if (captureCallback) {
    e.preventDefault();
    e.stopPropagation();
    const combo = eventToCombo(e);
    if (combo) {
      const cb = captureCallback;
      captureCallback = null;
      cb(combo);
    }
    return;
  }

  if (!enabled) return;

  // Don't intercept when a modal is open — let the modal handle its own keyboard events
  const modalOverlay = document.getElementById('modal-overlay');
  if (modalOverlay && !modalOverlay.classList.contains('hidden')) return;

  // Don't intercept when typing in form fields
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    // Allow Escape to blur out of inputs
    if (e.key === 'Escape') {
      e.target.blur();
      e.preventDefault();
    }
    return;
  }

  const combo = eventToCombo(e);
  if (!combo) return;

  const actionIds = comboToActions.get(combo);
  if (!actionIds || actionIds.length === 0) return;

  e.preventDefault();
  e.stopPropagation();

  // Execute all actions bound to this combo
  for (const id of actionIds) {
    const action = actions.get(id);
    if (action?.handler) {
      action.handler();
    }
  }
}

// ── Public API for shortcut management ──

/**
 * Get all registered actions, grouped by category.
 * @returns {Map<string, Array>} category -> [{id, name, description, defaults, shortcuts}]
 */
function getActionsByCategory() {
  const grouped = new Map();
  for (const [id, action] of actions) {
    const cat = action.category;
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push({
      id: action.id,
      name: action.name,
      description: action.description,
      defaults: action.defaults,
      shortcuts: [...action.shortcuts],
    });
  }
  return grouped;
}

/**
 * Get the current overrides object (only actions that differ from defaults).
 * This is what gets saved to settings.
 */
function getOverrides() {
  const overrides = {};
  for (const [id, action] of actions) {
    const dStr = JSON.stringify(action.defaults);
    const sStr = JSON.stringify(action.shortcuts);
    if (dStr !== sStr) {
      overrides[id] = [...action.shortcuts];
    }
  }
  return overrides;
}

/**
 * Add a shortcut combo to an action (append).
 */
function addShortcut(actionId, combo) {
  const action = actions.get(actionId);
  if (!action) return;
  if (!action.shortcuts.includes(combo)) {
    action.shortcuts.push(combo);
    rebuildLookup();
  }
}

/**
 * Remove a shortcut combo from an action.
 */
function removeShortcut(actionId, combo) {
  const action = actions.get(actionId);
  if (!action) return;
  action.shortcuts = action.shortcuts.filter(c => c !== combo);
  rebuildLookup();
}

/**
 * Reset an action's shortcuts to its defaults.
 */
function resetAction(actionId) {
  const action = actions.get(actionId);
  if (!action) return;
  action.shortcuts = [...action.defaults];
  rebuildLookup();
}

/**
 * Reset all actions to defaults.
 */
function resetAll() {
  for (const [id, action] of actions) {
    action.shortcuts = [...action.defaults];
  }
  rebuildLookup();
}

/**
 * Enter capture mode: the next keypress will be passed to the callback
 * as a combo string, instead of executing any action.
 */
function startCapture(callback) {
  captureCallback = callback;
}

/**
 * Cancel capture mode.
 */
function cancelCapture() {
  captureCallback = null;
}

/**
 * Check if currently in capture mode.
 */
function isCapturing() {
  return captureCallback !== null;
}

/**
 * Temporarily disable all shortcuts (e.g. when a modal is open).
 */
function disable() { enabled = false; }
function enable() { enabled = true; }

function destroy() {
  document.removeEventListener('keydown', handleKeyDown, true);
}

export const keyboard = {
  registerAction,
  init,
  eventToCombo,
  formatCombo,
  getActionsByCategory,
  getOverrides,
  addShortcut,
  removeShortcut,
  resetAction,
  resetAll,
  startCapture,
  cancelCapture,
  isCapturing,
  disable,
  enable,
  destroy,
};
