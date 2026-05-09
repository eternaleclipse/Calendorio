/**
 * Keyboard shortcut system with interaction zones.
 *
 * Zones:
 *   Hierarchical named regions of the UI (e.g. 'sidebar', 'sidebar/calendarList').
 *   Each action declares which zone(s) it belongs to. When a key combo fires,
 *   only actions whose zone matches the active zone (or 'global') are dispatched.
 *   See design/plan_interaction_zones.md for the full design.
 *
 * Actions:
 *   Registered with an id, metadata, default shortcuts, zone(s), and handler.
 *   User overrides are loaded from settings and stored as { actionId: [combo, ...] }.
 *   Multiple combos can be assigned to one action (append, not replace).
 *
 * Combos:
 *   A string like "t", "Ctrl+a", "Shift+ArrowDown", "Meta+k".
 *   Ctrl and Meta are treated as distinct modifiers.
 *
 * mirrorOf:
 *   An action can mirror another's shortcuts (e.g. storage.next-event mirrors
 *   event.next). When the source action's shortcuts change, the mirror updates
 *   automatically. Mirrored actions have different handlers but share combos.
 *
 * Collision detection:
 *   getCollisions() returns combos mapped to 2+ actions in overlapping zones.
 *   Same combo in non-overlapping zones (e.g. mainView vs sidebar) is not a collision.
 */

import { get as stateGet, set as stateSet, subscribe as stateSubscribe } from './state.js';
import { showToast } from './util/toast.js';
import { createLogger } from './util/logger.js';

const log = createLogger('keyboard');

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

/** Short context string for keyboard logs — truncated selection ID. */
function selectionSummary() {
  const id = stateGet('selectedEventId');
  return id ? `selected=${id.slice(0, 8)}` : 'no selection';
}

// ── Zone registry ────────────────────────────────────────────────────────────

const zones = new Map(); // zone name -> () => HTMLElement

/**
 * Register an interaction zone.
 * @param {string} name - Hierarchical name, e.g. 'sidebar/calendarList'
 * @param {function(): HTMLElement} getElement - Returns the DOM scope for this zone
 */
export function registerZone(name, getElement) {
  zones.set(name, getElement);
}

/** @returns {Map<string, HTMLElement>} zone name → current DOM element */
export function getZones() {
  const result = new Map();
  for (const [name, getEl] of zones) {
    const el = getEl();
    if (el) result.set(name, el);
  }
  return result;
}

/**
 * Check if an action's zone list matches the current active zone.
 * Matching rule:
 *   - 'global' always matches
 *   - Exact match: zone === activeZone
 *   - Parent match: activeZone starts with zone + '/'
 * @param {string[]} actionZones - The action's zone list
 * @param {string} activeZone - The current active zone
 * @returns {boolean}
 */
export function zoneMatches(actionZones, activeZone) {
  for (const z of actionZones) {
    if (z === 'global') return true;
    if (z === activeZone) return true;
    if (activeZone.startsWith(z + '/')) return true;
  }
  return false;
}

/**
 * Check if two zone lists have any overlap (for conflict detection).
 * Two zones overlap if either could match when the other is active.
 */
export function zonesOverlap(zonesA, zonesB) {
  for (const a of zonesA) {
    for (const b of zonesB) {
      if (a === 'global' || b === 'global') return true;
      if (a === b) return true;
      if (a.startsWith(b + '/') || b.startsWith(a + '/')) return true;
    }
  }
  return false;
}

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
 * @param {string|string[]} [opts.zone='global'] - Zone(s) where this action fires
 * @param {string} [opts.mirrorOf] - Action ID to inherit shortcuts from
 * @param {Function} opts.handler - Called when the shortcut fires
 */
export function registerAction(id, { name, category, description = '', defaults, zone = 'global', mirrorOf, handler }) {
  const zoneList = Array.isArray(zone) ? zone : [zone];
  const normalized = defaults.map(normalizeCombo);
  actions.set(id, {
    id, name, category, description,
    defaults: normalized,
    shortcuts: [...normalized],
    zone: zoneList,
    mirrorOf: mirrorOf || null,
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
  document.addEventListener('focusin', handleFocusIn);
  stateSubscribe('activeZone', (zone) => {
    if (!zones.has(zone)) {
      showToast(`Unknown zone: "${zone}"`, { type: 'warn', duration: 5000 });
    }
  });
}

/**
 * When DOM focus moves into a registered zone's element, update activeZone.
 * The most specific (deepest) matching zone wins.
 */
function handleFocusIn(e) {
  let best = null;
  let bestDepth = -1;
  for (const [name, getEl] of zones) {
    const el = getEl();
    if (el && el.contains(e.target)) {
      const depth = name.split('/').length;
      if (depth > bestDepth) { best = name; bestDepth = depth; }
    }
  }
  if (best && best !== stateGet('activeZone')) {
    const prev = stateGet('activeZone');
    stateSet('activeZone', best);
    log.debug(`zone: "${prev}" → "${best}"`);
  }
}

function resolvedShortcuts(action) {
  if (action.mirrorOf) {
    const source = actions.get(action.mirrorOf);
    return source ? source.shortcuts : action.shortcuts;
  }
  return action.shortcuts;
}

function rebuildLookup() {
  comboToActions.clear();
  for (const [id, action] of actions) {
    for (const combo of resolvedShortcuts(action)) {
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
      log.debug('capture: cancelled');
      onCancel?.();
      return;
    }
    const combo = eventToCombo(e);
    if (combo) {
      log.debug(`capture: "${combo}"`);
      const cb = captureCallback;
      captureCallback = null;
      cb(combo);
    }
    return;
  }

  if (!enabled) {
    log.debug('disabled — key ignored');
    return;
  }

  const modalOverlay = document.getElementById('modal-overlay');
  if (modalOverlay && !modalOverlay.classList.contains('hidden')) {
    log.debug(`modal open — yielding combo="${eventToCombo(e) ?? e.key}"`);
    return;
  }

  // Let context menu handle keys when it's open (Escape, ArrowUp/Down, Enter)
  if (_contextMenuOpenFn?.()) {
    log.debug(`context menu open — yielding combo="${eventToCombo(e) ?? e.key}"`);
    return;
  }

  // Run interceptor stack (LIFO — most recently pushed has priority)
  for (let i = _keyInterceptors.length - 1; i >= 0; i--) {
    if (_keyInterceptors[i](e) === true) {
      log.debug(`interceptor [${i}/${_keyInterceptors.length}] consumed "${e.key}"`);
      return;
    }
  }

  const tag = e.target.tagName;
  const inTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (inTextInput) {
    if (e.key === 'Escape') {
      e.target.blur();
      e.preventDefault();
      log.debug('text input: Escape → blur');
      return;
    }
    // Bare keys in inputs → type normally, don't dispatch shortcuts
    if (!e.ctrlKey && !e.metaKey && !e.altKey) return;
    // Modifier combos in inputs: continue to zone filtering below.
  }

  const combo = eventToCombo(e);
  if (!combo) return;

  const actionIds = comboToActions.get(combo);
  if (!actionIds || actionIds.length === 0) return;

  const activeZone = stateGet('activeZone') || 'mainView';
  const matched = [];
  for (const id of actionIds) {
    const action = actions.get(id);
    if (!action?.handler) continue;
    if (!zoneMatches(action.zone, activeZone)) continue;
    // In text inputs, only global-zone actions fire
    if (inTextInput && !action.zone.includes('global')) continue;
    matched.push(action);
  }

  if (matched.length === 0) {
    log.debug(
      `filtered: "${combo}" zone="${activeZone}" — candidates [${actionIds.join(', ')}] ${selectionSummary()}`,
      { candidates: actionIds.map(id => ({ id, zones: actions.get(id)?.zone })) },
    );
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  const matchedIds = matched.map(a => a.id);
  log.debug(`dispatch: "${combo}" zone="${activeZone}" → [${matchedIds.join(', ')}] ${selectionSummary()}`);

  for (const action of matched) {
    action.handler();
  }
}

// ── Public shortcut management API ────────────────────────────────────────────

/**
 * Get the current shortcut combos for an action (resolves mirrorOf).
 * @param {string} actionId - e.g. 'ui.settings'
 * @returns {string[]} current combos (empty if action not found)
 */
export function getShortcuts(actionId) {
  const action = actions.get(actionId);
  if (!action) return [];
  return [...resolvedShortcuts(action)];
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
      shortcuts: [...resolvedShortcuts(action)],
      zone: action.zone,
      mirrorOf: action.mirrorOf,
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
 * Returns combos mapped to 2+ actions in overlapping zones.
 * Same combo in non-overlapping zones is NOT a collision.
 * Mirrored action pairs are excluded (they intentionally share combos).
 * @returns {Array<{combo: string, actionIds: string[]}>}
 */
export function getCollisions() {
  const collisions = [];
  for (const [combo, actionIds] of comboToActions) {
    if (actionIds.length <= 1) continue;
    // Find pairs with overlapping zones (excluding mirror pairs)
    const conflicting = [];
    for (let i = 0; i < actionIds.length; i++) {
      const a = actions.get(actionIds[i]);
      if (!a) continue;
      let hasOverlap = false;
      for (let j = 0; j < actionIds.length; j++) {
        if (i === j) continue;
        const b = actions.get(actionIds[j]);
        if (!b) continue;
        // Skip mirror pairs
        if (a.mirrorOf === b.id || b.mirrorOf === a.id) continue;
        if (zonesOverlap(a.zone, b.zone)) { hasOverlap = true; break; }
      }
      if (hasOverlap) conflicting.push(actionIds[i]);
    }
    if (conflicting.length > 1) {
      collisions.push({ combo, actionIds: conflicting });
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
  log.debug(`interceptor pushed (depth: ${_keyInterceptors.length})`);
  return () => removeKeyInterceptor(fn);
}

export function removeKeyInterceptor(fn) {
  const idx = _keyInterceptors.indexOf(fn);
  if (idx !== -1) {
    _keyInterceptors.splice(idx, 1);
    log.debug(`interceptor removed (depth: ${_keyInterceptors.length})`);
  }
}

// Backward-compatible shim: wraps push/remove for existing callers (drag.js etc.)
let _exclusiveUninstall = null;
export function setExclusiveKeyHandler(fn) {
  if (_exclusiveUninstall) { _exclusiveUninstall(); _exclusiveUninstall = null; }
  if (fn) _exclusiveUninstall = pushKeyInterceptor(fn);
}

/**
 * Append a zone to an existing action's zone list.
 * Used by extensions to extend core actions into their zone without
 * creating a dependency from core → extension.
 * @param {string} actionId - action to extend
 * @param {string} zone - zone to add
 */
export function addActionZone(actionId, zone) {
  const action = actions.get(actionId);
  if (!action) return;
  if (action.zone.includes(zone)) return;
  action.zone.push(zone);
  if (initialized) rebuildLookup();
}

export function setContextMenuOpenFn(fn) { _contextMenuOpenFn = fn; }

export function destroy() {
  document.removeEventListener('keydown', handleKeyDown, true);
  document.removeEventListener('focusin', handleFocusIn);
}

export function _resetForTesting() {
  actions.clear();
  comboToActions.clear();
  initialized = false;
}
