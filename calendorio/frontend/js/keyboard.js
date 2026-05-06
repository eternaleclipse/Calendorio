/**
 * Keyboard shortcut system.
 *
 * - Actions are registered with an id, metadata, default shortcuts, and handler.
 * - User overrides are loaded from settings and stored as { actionId: [combo, ...] }.
 * - Multiple combos can be assigned to one action (append, not replace).
 * - A combo is a string like "t", "Ctrl+a", "Shift+ArrowDown", "Meta+k".
 *   Note: Ctrl and Meta are treated as distinct modifiers.
 * - Capture mode: for the shortcuts dialog, captures the next keypress as a combo string.
 * - Collision detection: getCollisions() returns combos mapped to 2+ actions.
 * - Shortcut undo: undoShortcutChange() reverses the last add/remove/reset operation.
 */

const actions = new Map();
const comboToActions = new Map(); // combo string -> [action id, ...]
let captureCallback = null;
let captureOnCancel = null;
let enabled = true;
let initialized = false;
// Key interceptor stack: LIFO priority. Return true to consume, false to pass through.
const _keyInterceptors = [];
// Injected by context-menu.js to avoid circular import
let _contextMenuOpenFn = null;

// ── Shortcut change undo stack ────────────────────────────────────────────────

const shortcutUndoStack = [];

function pushShortcutUndo(entry) {
  shortcutUndoStack.push(entry);
}

// ── Combo normalization ──────────────────────────────────────────────────────

/**
 * Normalize a combo string so that single-character segments (i.e. key names,
 * not modifiers like "Ctrl" or special keys like "ArrowDown") are lowercased.
 * This makes combo matching case-insensitive for letters while leaving
 * modifier names and multi-character key names untouched.
 *   "Ctrl+Shift+P" → "Ctrl+Shift+p"
 *   "Shift+J"      → "Shift+j"
 *   "Ctrl+ArrowUp" → "Ctrl+ArrowUp"  (unchanged)
 */
export function normalizeCombo(combo) {
  return combo.split('+').map(
    part => part.length === 1 ? part.toLowerCase() : part
  ).join('+');
}

// ── Action registration ───────────────────────────────────────────────────────

/**
 * Register an action.
 * @param {string} id - e.g. 'nav.today'
 * @param {Object} opts
 * @param {string} opts.name - Human-readable name
 * @param {string} opts.category - Grouping for the settings UI
 * @param {string} [opts.description]
 * @param {string[]} opts.defaults - Default key combos
 * @param {Function} opts.handler - Called when the shortcut fires
 */
export function registerAction(id, { name, category, description = '', defaults, handler }) {
  const normalized = defaults.map(normalizeCombo);
  actions.set(id, {
    id, name, category, description,
    defaults: normalized,
    shortcuts: [...normalized],
    handler,
  });
  if (initialized) rebuildLookup();
}

/**
 * Initialize: apply user overrides, build lookup, start listening.
 * @param {Object} savedShortcuts - { actionId: [combo, ...] } from settings
 */
export function init(savedShortcuts = {}) {
  for (const [actionId, combos] of Object.entries(savedShortcuts)) {
    const action = actions.get(actionId);
    if (action && Array.isArray(combos)) {
      action.shortcuts = combos.map(normalizeCombo);
    }
  }
  rebuildLookup();
  initialized = true;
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

// ── Key event handling ────────────────────────────────────────────────────────

/**
 * Convert a KeyboardEvent to a combo string.
 * Ctrl and Meta are kept separate so they can be bound independently.
 * Returns null for bare modifier presses.
 * Single-character keys are lowercased so combos are case-insensitive.
 */
export function eventToCombo(e) {
  const key = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return null;

  const parts = [];
  if (e.ctrlKey)  parts.push('Ctrl');
  if (e.metaKey)  parts.push('Meta');
  if (e.altKey)   parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let normalizedKey = key;
  if (normalizedKey === ' ') normalizedKey = 'Space';
  if (normalizedKey.length === 1) normalizedKey = normalizedKey.toLowerCase();

  parts.push(normalizedKey);
  return parts.join('+');
}

/**
 * Format a combo string for display.
 */
export function formatCombo(combo) {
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
    .replace('Meta', '\u2318')
    .replace('Shift', '\u21E7')
    .replace('Alt', '\u2325')
    .replace(/\+/g, ' ');
}

function handleKeyDown(e) {
  if (captureCallback) {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      captureCallback = null;
      const onCancel = captureOnCancel;
      captureOnCancel = null;
      onCancel?.();
      return;
    }
    const combo = eventToCombo(e);
    if (combo) {
      const cb = captureCallback;
      captureCallback = null;
      cb(combo);
    }
    return;
  }

  if (!enabled) return;

  const modalOverlay = document.getElementById('modal-overlay');
  if (modalOverlay && !modalOverlay.classList.contains('hidden')) return;

  // Let context menu handle keys when it's open (Escape, ArrowUp/Down, Enter)
  if (_contextMenuOpenFn?.()) return;

  // Run interceptor stack (LIFO — most recently pushed has priority)
  for (let i = _keyInterceptors.length - 1; i >= 0; i--) {
    if (_keyInterceptors[i](e) === true) return;
  }

  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape') {
      e.target.blur();
      e.preventDefault();
      return;
    }
    // Bare keys in inputs → type normally, don't dispatch shortcuts
    if (!e.ctrlKey && !e.metaKey) return;
    // Universal text editing shortcuts — these must reach the browser in text inputs:
    //   A=select all, C=copy, V=paste, X=cut, Z=undo, Y=redo
    // All other Ctrl combos (Ctrl+B, Ctrl+D, Ctrl+Enter, etc.) dispatch as app shortcuts.
    // TODO(interaction-zones): Remove this list — zone system will handle it.
    //   See design/plan_interaction_zones.md
    if ('acvxzy'.includes(e.key.toLowerCase()) && !e.shiftKey && !e.altKey) return;
  }

  const combo = eventToCombo(e);
  if (!combo) return;

  const actionIds = comboToActions.get(combo);
  if (!actionIds || actionIds.length === 0) return;

  e.preventDefault();
  e.stopPropagation();

  for (const id of actionIds) {
    const action = actions.get(id);
    if (action?.handler) action.handler();
  }
}

// ── Public shortcut management API ────────────────────────────────────────────

/**
 * Get the current shortcut combos for an action.
 * @param {string} actionId - e.g. 'ui.settings'
 * @returns {string[]} current combos (empty if action not found)
 */
export function getShortcuts(actionId) {
  const action = actions.get(actionId);
  return action ? [...action.shortcuts] : [];
}

/**
 * Invoke a registered action's handler by ID.
 * @param {string} actionId
 */
export function fireAction(actionId) {
  const action = actions.get(actionId);
  action?.handler?.();
}

/**
 * Get all registered actions, grouped by category.
 * @returns {Map<string, Array>}
 */
export function getActionsByCategory() {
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
 * Get the current overrides (actions that differ from their defaults).
 * This is what gets saved to settings.
 */
export function getOverrides() {
  const overrides = {};
  for (const [id, action] of actions) {
    if (JSON.stringify(action.defaults) !== JSON.stringify(action.shortcuts)) {
      overrides[id] = [...action.shortcuts];
    }
  }
  return overrides;
}

/**
 * Returns combos that are currently mapped to more than one action.
 * @returns {Array<{combo: string, actionIds: string[]}>}
 */
export function getCollisions() {
  const collisions = [];
  for (const [combo, actionIds] of comboToActions) {
    if (actionIds.length > 1) {
      collisions.push({ combo, actionIds: [...actionIds] });
    }
  }
  return collisions;
}

/**
 * Add a shortcut combo to an action (append, not replace).
 * Supports undo via undoShortcutChange().
 */
export function addShortcut(actionId, combo) {
  combo = normalizeCombo(combo);
  const action = actions.get(actionId);
  if (!action || action.shortcuts.includes(combo)) return;
  action.shortcuts.push(combo);
  rebuildLookup();
  pushShortcutUndo({
    description: `Add "${combo}" to ${actionId}`,
    undo: () => {
      const a = actions.get(actionId);
      if (a) {
        a.shortcuts = a.shortcuts.filter(c => c !== combo);
        rebuildLookup();
      }
    },
  });
}

/**
 * Remove a shortcut combo from an action.
 * Supports undo via undoShortcutChange().
 */
export function removeShortcut(actionId, combo) {
  combo = normalizeCombo(combo);
  const action = actions.get(actionId);
  if (!action || !action.shortcuts.includes(combo)) return;
  action.shortcuts = action.shortcuts.filter(c => c !== combo);
  rebuildLookup();
  pushShortcutUndo({
    description: `Remove "${combo}" from ${actionId}`,
    undo: () => {
      const a = actions.get(actionId);
      if (a && !a.shortcuts.includes(combo)) {
        a.shortcuts.push(combo);
        rebuildLookup();
      }
    },
  });
}

/**
 * Reset an action's shortcuts to its defaults.
 * Supports undo via undoShortcutChange().
 */
export function resetAction(actionId) {
  const action = actions.get(actionId);
  if (!action) return;
  const snapshot = [...action.shortcuts];
  action.shortcuts = [...action.defaults];
  rebuildLookup();
  pushShortcutUndo({
    description: `Reset shortcuts for ${actionId}`,
    undo: () => {
      const a = actions.get(actionId);
      if (a) {
        a.shortcuts = snapshot;
        rebuildLookup();
      }
    },
  });
}

/**
 * Reset all actions to their defaults.
 * Supports undo via undoShortcutChange().
 */
export function resetAll() {
  const snapshots = {};
  for (const [id, action] of actions) {
    snapshots[id] = [...action.shortcuts];
    action.shortcuts = [...action.defaults];
  }
  rebuildLookup();
  pushShortcutUndo({
    description: 'Reset all shortcuts',
    undo: () => {
      for (const [id, snap] of Object.entries(snapshots)) {
        const action = actions.get(id);
        if (action) action.shortcuts = snap;
      }
      rebuildLookup();
    },
  });
}

/**
 * Undo the last shortcut add/remove/reset operation.
 * Returns true if something was undone, false if the stack was empty.
 */
export function undoShortcutChange() {
  const entry = shortcutUndoStack.pop();
  if (!entry) return false;
  entry.undo();
  return true;
}

// ── Capture mode ──────────────────────────────────────────────────────────────

export function startCapture(callback, onCancel = null) {
  captureCallback = callback;
  captureOnCancel = onCancel;
}

export function cancelCapture() {
  captureCallback = null;
  captureOnCancel = null;
}

export function isCapturing() {
  return captureCallback !== null;
}

// ── Enable / disable ──────────────────────────────────────────────────────────

export function disable() { enabled = false; }
export function enable()  { enabled = true; }

// ── Key interceptor stack ─────────────────────────────────────────────────────

/**
 * Push a key interceptor onto the stack.
 * Interceptors are called LIFO (most recently pushed = highest priority).
 * Return true from fn to consume the event; false/undefined to pass through.
 * @param {function(KeyboardEvent): boolean} fn
 * @returns {function(): void} uninstall function
 */
export function pushKeyInterceptor(fn) {
  _keyInterceptors.push(fn);
  return () => removeKeyInterceptor(fn);
}

export function removeKeyInterceptor(fn) {
  const idx = _keyInterceptors.indexOf(fn);
  if (idx !== -1) _keyInterceptors.splice(idx, 1);
}

// Backward-compatible shim: wraps push/remove for existing callers (drag.js etc.)
let _exclusiveUninstall = null;
export function setExclusiveKeyHandler(fn) {
  if (_exclusiveUninstall) { _exclusiveUninstall(); _exclusiveUninstall = null; }
  if (fn) _exclusiveUninstall = pushKeyInterceptor(fn);
}

export function setContextMenuOpenFn(fn) { _contextMenuOpenFn = fn; }

export function destroy() {
  document.removeEventListener('keydown', handleKeyDown, true);
}
