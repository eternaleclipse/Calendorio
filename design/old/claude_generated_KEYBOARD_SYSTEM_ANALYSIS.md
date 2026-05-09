# Keyboard & Modal System Architecture Analysis

## Overview
The codebase implements a sophisticated hierarchical keyboard shortcut system with interaction zones, modal priority, and key interception. This document maps the complete architecture for designing logging and debugging.

---

## 1. KEYBOARD.JS - Core Handler System

### 1.1 Core Data Structures

**Actions Registry (`actions: Map`)**
- Map of action ID → action object
- Each action contains:
  - `id`: string (e.g., 'nav.today', 'ui.settings')
  - `name`: human-readable name
  - `category`: for settings UI grouping
  - `description`: optional help text
  - `defaults`: original default shortcuts (immutable)
  - `shortcuts`: current active shortcuts (user-overridable)
  - `zone`: string[] - list of zones where action fires
  - `mirrorOf`: optional source action ID (inherits its shortcuts)
  - `handler`: function to call when shortcut fires

**Combo Lookup (`comboToActions: Map`)**
- Map of combo string → [action IDs]
- Built by `rebuildLookup()` after any shortcut change
- Example: "Ctrl+a" → ['edit.selectAll', 'nav.selectAll']

**Zone Registry (`zones: Map`)**
- Map of zone name → `() => HTMLElement` getter function
- Example entries:
  - `'mainView'` → returns `.day-view-wrapper` or `#view-container`
  - `'sidebar'` → returns `#calendar-panel`
  - `'sidebar/calendarList'` → returns `.calendar-list-wrapper`
  - `'sidebar/searchPanel'` → returns `.search-panel-wrapper`
  - User extensions add: `'storageArea'` → returns `#right-panel`

**Interception Stack (`_keyInterceptors: []`)**
- LIFO priority array of `fn(KeyboardEvent): boolean` functions
- Return `true` = consume event (stop propagation)
- Return `false/undefined` = pass through
- Used by: drag.js, drag_create.js (mutual exclusion during drag)

### 1.2 Zones System

**Zone Hierarchy**
```
Zones form a hierarchical tree with "/" as path separator:
  - 'mainView'          (primary calendar view)
  - 'sidebar'           (left panel parent)
    - 'sidebar/calendarList'   (calendar list child)
    - 'sidebar/searchPanel'    (search panel child)
  - 'storageArea'       (right panel, added by extension)
  - 'global'            (special token, NOT a registered zone)
```

**Zone Matching Rules** (`zoneMatches(actionZones, activeZone)`)
1. If action includes `'global'` → always matches (fires anywhere)
2. Exact match: `actionZone === activeZone`
3. Parent match: `activeZone.startsWith(actionZone + '/')`
   - Example: action in `'sidebar'` matches when activeZone is `'sidebar/calendarList'`

**Active Zone Tracking** (`activeZone` in state)
- Stored in global state (initial: `'mainView'`)
- Updated by `handleFocusIn()` when DOM focus enters a registered zone element
- Most specific zone wins (deepest in hierarchy)
- Example: Focus on input in calendar list → activeZone becomes `'sidebar/calendarList'`
- Subscribers (keyboard.js) validate unknown zones and show warning toast

**Zone Switching**
- Automatic: handleFocusIn listens to focusin events
- Manual: Extensions call `setActiveZone(zoneName)` from extension API
- Example: calendar-panel.js manually sets activeZone based on interaction

### 1.3 Combo Normalization

**normalizeCombo(combo)**
- Single-character keys → lowercase (e.g., "P" → "p")
- Multi-character keys untouched (e.g., "ArrowUp", "Enter")
- Modifiers preserved (Ctrl, Meta, Shift, Alt)
- Examples:
  - `"Ctrl+Shift+P"` → `"Ctrl+Shift+p"`
  - `"Shift+J"` → `"Shift+j"`
  - `"Ctrl+ArrowUp"` → `"Ctrl+ArrowUp"` (unchanged)

**eventToCombo(e: KeyboardEvent)**
- Converts KeyboardEvent to combo string
- Builds parts array: `['Ctrl'?, 'Meta'?, 'Alt'?, 'Shift'?] + [key]`
- Key normalization:
  - Space → 'Space'
  - Single char → lowercase
  - Multi-char → unchanged (ArrowDown, Enter, etc.)
- Returns `null` for bare modifier presses (Ctrl alone, etc.)

---

## 2. KEY DISPATCH FLOW

### 2.1 Event Listeners Setup

**In `init(savedShortcuts)`**
```javascript
document.addEventListener('keydown', handleKeyDown, true);     // Capture phase
document.addEventListener('focusin', handleFocusIn);           // Bubble phase
stateSubscribe('activeZone', validateZone);                    // Monitor zone changes
```

- **Capture phase** (true): fires before any content handlers, highest priority
- **focusin**: tracks focus to update activeZone

### 2.2 Complete Dispatch Chain

When a key is pressed, `handleKeyDown(e)` runs through this sequence:

#### Step 1: Capture Mode
```javascript
if (captureCallback) {
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') {
    // Cancel capture, run onCancel callback
    return;
  }
  if (combo = eventToCombo(e)) {
    // Fire capture callback with combo
    captureCallback(combo);
  }
  return;
}
```
- **Priority: Highest**
- **Used by**: Settings dialog for recording new shortcuts
- **Behavior**: Intercepts all keys except modifiers; Escape cancels
- **Side effect**: Blocks all other handlers

#### Step 2: Global Enable Check
```javascript
if (\!enabled) return;
```
- Keyboard system can be disabled via `disable()` / `enable()`
- Currently used: No active usage found, but available for extensions

#### Step 3: Modal Overlay Check
```javascript
const modalOverlay = document.getElementById('modal-overlay');
if (modalOverlay && \!modalOverlay.classList.contains('hidden')) return;
```
- **Priority: Very High** (second only to capture mode)
- **Behavior**: If ANY modal is visible, keyboard.js handlers don't run
- **Reason**: Modal has own key dispatch system (modal-keys.js)
- **NOTE**: Modal's toggleAction and searchable input have special handling

#### Step 4: Context Menu Check
```javascript
if (_contextMenuOpenFn?.()) return;
```
- **Priority: Very High** (third check)
- **Used by**: Context menu (receives Escape, ArrowUp/Down, Enter)
- **Behavior**: When context menu is open, keyboard.js passes control
- **Integration**: context-menu.js calls `setContextMenuOpenFn(() => activeMenu \!== null)`

#### Step 5: Key Interceptor Stack
```javascript
for (let i = _keyInterceptors.length - 1; i >= 0; i--) {
  if (_keyInterceptors[i](e) === true) return;
}
```
- **Priority: High** (LIFO - most recent first)
- **Used by**: 
  - `drag.js`: during drag-drop, intercepts keys to cancel drag
  - `drag_create.js`: during drag-create, similar pattern
  - `interaction/drag.js`: fallback if extension not loaded
- **Behavior**: Interceptors run in reverse registration order
- **Return value**: `true` = consume (stop), `false/undefined` = pass through
- **API**: `pushKeyInterceptor(fn)` returns uninstall function

#### Step 6: Text Input Detection
```javascript
const tag = e.target.tagName;
const inTextInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
if (inTextInput) {
  if (e.key === 'Escape') {
    e.target.blur();
    e.preventDefault();
    return;
  }
  // Bare keys (no modifiers) in inputs → type normally
  if (\!e.ctrlKey && \!e.metaKey) return;
  // Modifier combos continue to zone filtering (step 8)
}
```
- **Priority: Medium**
- **Behavior**:
  - Escape always blurs (for clearing focus with preventDefault)
  - Bare keys (letters, numbers, symbols) → type normally, don't dispatch shortcuts
  - Ctrl+/Meta+ combos → continue to zone matching (can fire global actions)
- **Example**: Typing in settings dialog:
  - "a" → types "a"
  - "Ctrl+a" → fires 'edit.selectAll' (if zone matches)

#### Step 7: Combo Lookup
```javascript
const combo = eventToCombo(e);
if (\!combo) return;  // Bare modifier

const actionIds = comboToActions.get(combo);
if (\!actionIds || actionIds.length === 0) return;
```
- Convert event to combo string
- Look up which actions are bound to this combo
- Return if no match

#### Step 8: Zone Filtering
```javascript
const activeZone = stateGet('activeZone') || 'mainView';
const matched = [];

for (const id of actionIds) {
  const action = actions.get(id);
  if (\!action?.handler) continue;
  
  // Zone match test
  if (\!zoneMatches(action.zone, activeZone)) continue;
  
  // In text inputs, only global-zone actions fire
  if (inTextInput && \!action.zone.includes('global')) continue;
  
  matched.push(action);
}

if (matched.length === 0) return;
```
- Filter actions based on current activeZone
- Text input constraint: only 'global' zone actions fire
- Build matched array

#### Step 9: Prevention & Dispatch
```javascript
e.preventDefault();
e.stopPropagation();

for (const action of matched) {
  action.handler();
}
```
- **Prevent browser defaults** (no navigation, etc.)
- **Stop propagation** (no bubble to content handlers)
- **Call all matched handlers** in order

### 2.3 Dispatch Summary Table

| Step | Check | Default | Priority | Stops? | Notes |
|------|-------|---------|----------|--------|-------|
| 1 | Capture mode | `captureCallback` null | Highest | Yes | Recording new shortcuts |
| 2 | Enabled | true | Very High | Yes | Global disable/enable |
| 3 | Modal overlay | hidden | Very High | Yes | Modal takes over |
| 4 | Context menu | not open | Very High | Yes | Menu consumes keys |
| 5 | Interceptors | empty | High | Yes | Drag/drag-create |
| 6 | Text input | varies | Medium | Conditional | Escape/modifiers only |
| 7 | Combo lookup | no match | Medium | Yes | No action bound |
| 8 | Zone match | no match | Low | Conditional | Wrong zone |
| 9 | Prevention | - | - | No | All matched fire |

---

## 3. MODAL KEYBOARD HANDLING

### 3.1 Modal Creation & Key Setup

**openModal(opts) → { modal, body, keys, ... }**

Location: `/frontend/js/components/modal.js`

Steps:
1. Get `#modal-overlay` element
2. Show overlay (remove 'hidden' class)
3. Create modal DOM structure (title, body, search, tabs)
4. **Create modal key registry**: `keys = createModalKeys()`
5. **Register defaults**: `registerModalDefaults(keys)`
6. **Attach keydown listener**: `document.addEventListener('keydown', onKeyDown)`
7. **Register toggle action listener** (capture phase, if `opts.toggleAction`):
   ```javascript
   onToggleKeyDown = (e) => {
     const combo = eventToCombo(e);
     if (getShortcuts(opts.toggleAction).includes(combo)) {
       e.preventDefault();
       e.stopImmediatePropagation();
       tryClose();
     }
   };
   document.addEventListener('keydown', onToggleKeyDown, true);  // Capture\!
   ```
8. **Emit popup:created event**: Extensions can register additional handlers
9. **Set up overlay click handlers**: Close when clicking outside modal

### 3.2 Modal Key Registry (`createModalKeys()`)

Location: `/frontend/js/components/modal-keys.js`

```javascript
const handlers = [];  // Array of { key, handler }

function on(key, handler) {
  handlers.push({ key, handler });
}

function dispatch(e, ctx) {
  const combo = eventToCombo(e);
  if (\!combo) return false;
  
  for (const h of handlers) {
    // Exact match or wildcard '*'
    if (h.key \!== combo && h.key \!== '*') continue;
    
    // Handler returns false → pass through
    // Handler returns anything else → consumed
    if (h.handler(e, ctx) \!== false) {
      e.preventDefault();
      return true;
    }
  }
  return false;
}

return { on, dispatch };
```

**Behavior**:
- Linear search through handlers in registration order
- First handler that doesn't return `false` wins
- If consumed, dispatcher calls `e.preventDefault()`
- Special case: `key === '*'` matches any combo (fallback)

**Context object (ctx)**:
```javascript
{
  modal: HTMLElement,           // The modal div
  body: HTMLElement,            // The scrollable body
  searchInput: HTMLElement|null,// Filter input if searchable
  tabBar: HTMLElement|null,     // Tab bar if tabs exist
  tryClose: Function,           // Safe close (runs onBeforeClose)
  opts: Object,                 // Original openModal options
}
```

### 3.3 Default Modal Handlers (`registerModalDefaults`)

Location: `/frontend/js/components/modal-behaviors.js`

Registered in order:

| Combo | Handler | Behavior |
|-------|---------|----------|
| Escape | escapeClose | Calls `tryClose()` |
| Enter | enterSubmit | Clicks `.btn-primary` (skip in textarea/select/button/search) |
| Ctrl+f, Meta+f | searchFocus | Focuses search input (if exists) |
| ArrowLeft, ArrowRight | tabSwitch | Navigate between tabs (if tabBar exists) |
| ArrowUp, ArrowDown | sectionHeaderNav | Navigate `.modal-section-header` elements |
| PageUp, PageDown | pageNav | Navigate sections by page |
| \* (wildcard) | resetPosition | Checks if combo matches 'ui.reset-popup-position' |
| Tab, Shift+Tab | trapFocus | Focus trap - loops back at boundaries |

**Key Features**:
- Handlers check prerequisites (tabBar exists? focus on header?) at runtime
- Return `false` to pass to next handler
- Return anything else = consumed
- Wildcard handler '*' runs last if no exact match consumed

### 3.4 Modal Integration with Global Keyboard

**Step 3 in dispatch chain** checks for modal overlay:
```javascript
const modalOverlay = document.getElementById('modal-overlay');
if (modalOverlay && \!modalOverlay.classList.contains('hidden')) return;
```

This means:
- When modal is visible, **keyboard.js actions don't fire**
- Modal's own handlers (via modal-keys.js) run instead
- **toggleAction** (if set) intercepts its shortcuts at capture phase
- **searchable input** has special Escape handling

**Toggle Action Pattern**:
```javascript
// Option: toggleAction: 'ui.settings'
onToggleKeyDown = (e) => {
  const combo = eventToCombo(e);
  if (getShortcuts('ui.settings').includes(combo)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    tryClose();
  }
};
// Register at capture phase (highest priority after capture mode)
document.addEventListener('keydown', onToggleKeyDown, true);
```

This allows:
- Same shortcut opens AND closes the modal
- Fires before other listeners see the event
- Works even when modal's own handlers don't consume it

**Cleanup on close**:
```javascript
function close() {
  overlay.classList.add('hidden');
  clearChildren(overlay);
  document.removeEventListener('keydown', onKeyDown);
  if (onToggleKeyDown) document.removeEventListener('keydown', onToggleKeyDown, true);
  // ... remove other listeners ...
}
```

---

## 4. COLLISION DETECTION

### 4.1 getCollisions()

Returns array of `{ combo, actionIds }` where:
- Same combo is bound to 2+ different actions
- Those actions' zones overlap

**Zone Overlap Definition**: 
- Both include 'global', OR
- Same zone, OR
- One is parent/child of other

**NOT a collision** (same combo, non-overlapping zones):
- Action A: zone=`['mainView']`, combo=`'Enter'`
- Action B: zone=`['sidebar']`, combo=`'Enter'`
- Reason: mainView and sidebar are siblings, never both active

**Mirror Pairs Excluded**: 
- `mirrorOf` relationships intentionally share combos
- Example: `storage.next-event` mirrors `event.next`
- Same combo, different zones, different handlers = OK

### 4.2 Example Collision

```javascript
registerAction('edit.selectAll', {
  zone: ['global'],
  defaults: ['Ctrl+a'],
  handler: () => { /* ... */ }
});

registerAction('nav.selectAll', {
  zone: ['mainView', 'sidebar'],
  defaults: ['Ctrl+a'],
  handler: () => { /* different behavior */ }
});

getCollisions();  // Returns:
// [{ combo: 'Ctrl+a', actionIds: ['edit.selectAll', 'nav.selectAll'] }]
```

Why collision?
- Both are bound to 'Ctrl+a'
- 'global' overlaps with 'mainView' and 'sidebar'
- When activeZone is 'mainView', both would match (if they weren't collisions)

---

## 5. KEY CAPTURE MODE

### 5.1 startCapture(callback, onCancel)

Used by: shortcuts-dialog.js when user clicks "Record" button

**Flow**:
1. User sees empty field, clicks "Record"
2. Dialog calls `startCapture((combo) => { /* save combo */ })`
3. Next key press (step 1 of dispatch) enters capture mode
4. **All keys** (except modifiers) are intercepted, converted to combo, passed to callback
5. Callback stores the recorded combo
6. Escape cancels and calls onCancel callback

**In dispatch chain**:
```javascript
if (captureCallback) {
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') {
    captureCallback = null;
    onCancel?.();
    return;
  }
  const combo = eventToCombo(e);
  if (combo) captureCallback(combo);
  return;  // Block all other processing
}
```

**Guarantees**:
- Highest priority (step 1)
- Intercepts ALL keys uniformly
- No zone/action/interceptor filtering
- Perfect for recording whatever user presses

---

## 6. MIRROR ACTIONS

### 6.1 Purpose

Allow different zones to use the same shortcuts but call different handlers.

**Example**:
```javascript
registerAction('event.next', {
  zone: ['mainView'],
  defaults: ['ArrowRight'],
  handler: () => selectNextEvent()
});

registerAction('storage.next-event', {
  zone: ['storageArea'],
  defaults: [],
  mirrorOf: 'event.next',  // Inherit 'ArrowRight'
  handler: () => selectNextStorageEvent()
});
```

**Behavior**:
- `storage.next-event.shortcuts` → returns `['ArrowRight']` (from source)
- When user changes source's shortcuts, mirror inherits changes
- Same combo, different handlers, non-overlapping zones = OK
- `getCollisions()` excludes mirror pairs

### 6.2 Resolution

**resolvedShortcuts(action)**:
```javascript
if (action.mirrorOf) {
  const source = actions.get(action.mirrorOf);
  return source ? source.shortcuts : action.shortcuts;
}
return action.shortcuts;
```

Used by:
- `rebuildLookup()`: builds comboToActions map
- `getShortcuts()`: public API
- `getActionsByCategory()`: for settings UI
- `getOverrides()`: for persistence

---

## 7. SHORTCUT MANAGEMENT API

### 7.1 Public Functions

**getShortcuts(actionId) → string[]**
- Returns current combos for action (resolves mirrorOf)
- Used by: modal toggle check, settings UI

**fireAction(actionId)**
- Directly invoke action handler by ID
- Used by: view rendering, command palette, etc.

**addShortcut(actionId, combo)**
- Append combo to action (NOT replace)
- Rebuilds lookup
- Supports undo

**removeShortcut(actionId, combo)**
- Remove combo from action
- Rebuilds lookup
- Supports undo

**resetAction(actionId)**
- Restore to defaults
- Rebuilds lookup
- Supports undo

**resetAll()**
- All actions to defaults
- Single undo to restore everything

**undoShortcutChange() → boolean**
- Pop from shortcutUndoStack
- Returns true if something was undone

**getOverrides() → Object**
- Returns actions that differ from defaults
- Format: `{ actionId: [combo, ...] }`
- What gets saved to settings

**getActionsByCategory() → Map<string, Array>**
- For settings UI
- Resolves mirrors
- Includes metadata

### 7.2 Lookup Rebuild

**rebuildLookup()**
- Called after any shortcut change
- Clears comboToActions
- Iterates all actions, resolves mirrors, populates lookup

```javascript
function rebuildLookup() {
  comboToActions.clear();
  for (const [id, action] of actions) {
    for (const combo of resolvedShortcuts(action)) {
      if (\!comboToActions.has(combo)) comboToActions.set(combo, []);
      comboToActions.get(combo).push(id);
    }
  }
}
```

---

## 8. CONTEXT MENU INTEGRATION

**setContextMenuOpenFn(fn)**

Context menu registers a function that returns whether menu is open:
```javascript
setContextMenuOpenFn(() => activeMenu \!== null);
```

**In dispatch chain** (step 4):
```javascript
if (_contextMenuOpenFn?.()) return;
```

When context menu is open:
- keyboard.js doesn't run any actions
- Menu's own handlers (navigableList.js) take over
- Supports: Escape, ArrowUp/Down, Enter
- Prevents main view actions from firing

---

## 9. EXTENSION KEYBOARD API

### 9.1 Available Methods

From `extensions.js` createExtensionAPI():

```javascript
// Action registration
registerAction: (id, opts) => registerAction(id, opts)
getActions: () => getActionsByCategory()
fireAction: (actionId) => fireAction(actionId)
getShortcuts: (actionId) => getShortcuts(actionId)

// Key interception (priority dispatch)
pushKeyInterceptor: (fn) => pushKeyInterceptor(fn)
  // Returns uninstall function
setExclusiveKeyHandler: (fn) => setExclusiveKeyHandler(fn)
  // Backward compatible wrapper around pushKeyInterceptor
  // Only one can be active at a time

// Event conversion
eventToCombo: (e) => eventToCombo(e)

// Capture mode (for recording shortcuts)
startCapture: (cb) => startCapture(cb)

// Zone management
registerZone: (name, getElement) => registerZone(name, getElement)
getZones: () => getZones()
setActiveZone: (zone) => stateSet('activeZone', zone)
addActionZone: (actionId, zone) => addActionZone(actionId, zone)
```

### 9.2 Key Interceptor Example (Drag)

From `extensions/drag.js`:
```javascript
let uninstall = null;

function startDrag(event) {
  uninstall = calendar.pushKeyInterceptor((evt) => {
    if (evt.key === 'Escape') {
      cancelDrag();
      return true;  // Consumed
    }
    return false;  // Pass through
  });
}

function endDrag() {
  uninstall?.();
  uninstall = null;
}
```

---

## 10. STATE & REACTIVE UPDATES

### 10.1 activeZone Tracking

**Stored in**: `state.js` global data object
- Initial value: `'mainView'`
- Subscribers: keyboard.js (validates unknown zones)
- Updated by: handleFocusIn (automatic) or setActiveZone API (manual)

**Subscriber in keyboard.js**:
```javascript
stateSubscribe('activeZone', (zone) => {
  if (\!zones.has(zone)) {
    showToast(`Unknown zone: "${zone}"`, { type: 'warn', duration: 5000 });
  }
});
```

Shows warning toast if code tries to set a zone that wasn't registered.

---

## 11. EDGE CASES & SPECIAL BEHAVIORS

### 11.1 Focus & Zone Switching

**handleFocusIn(e)** updates activeZone automatically:
```javascript
function handleFocusIn(e) {
  let best = null;
  let bestDepth = -1;
  
  for (const [name, getEl] of zones) {
    const el = getEl();
    if (el && el.contains(e.target)) {
      const depth = name.split('/').length;
      if (depth > bestDepth) { 
        best = name; 
        bestDepth = depth; 
      }
    }
  }
  
  if (best && best \!== stateGet('activeZone')) {
    stateSet('activeZone', best);
  }
}
```

**Behavior**:
- Runs on every focusin event (bubble phase)
- Finds deepest matching zone
- Only updates if changed (prevents redundant subscribers)
- Example: Focus on input in calendar list → `'sidebar/calendarList'`

### 11.2 Modal Overlay & Global Zone

**Important note in app.js**:
```javascript
// 'global' is NOT a registered zone — it's a special token in zoneMatches.
// Registering it would make focusin set activeZone to 'global' 
// (matching documentElement), which breaks non-global actions 
// since 'mainView' doesn't match activeZone 'global'.
```

Why?
- If 'global' were registered, focusin would set activeZone to 'global'
- But actions declared `zone: 'mainView'` wouldn't match 'global' activeZone
- Solution: 'global' is special token in zoneMatches, not a real zone

### 11.3 Text Input Handling

**Escape in inputs**: Always blur + preventDefault
```javascript
if (e.key === 'Escape') {
  e.target.blur();
  e.preventDefault();
  return;
}
```

**Bare keys in inputs**: Type normally (don't dispatch)
```javascript
if (\!e.ctrlKey && \!e.metaKey) return;
```

**Modifier combos in inputs**: Can dispatch global actions only
```javascript
// After this check, zone filtering runs
// But step 8 adds: if (inTextInput && \!action.zone.includes('global')) continue;
```

### 11.4 Keyboard System Enable/Disable

Functions exist but not actively used:
- `disable()` - prevents all handlers
- `enable()` - re-enables handlers
- Available for extensions that need to suppress shortcuts temporarily

### 11.5 Modal Searchable Input

Special handling in modal.js:
```javascript
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && searchInput.value) {
    searchInput.value = '';
    opts.searchable.onFilter?.('');
    e.stopPropagation();
  }
});
```

- Escape clears filter instead of closing modal
- stopPropagation prevents modal's Escape handler from firing
- Allows user to clear filter without closing modal

---

## 12. FILE LOCATIONS SUMMARY

| File | Purpose |
|------|---------|
| `/frontend/js/keyboard.js` | Core handler system, dispatch chain, zones |
| `/frontend/js/components/modal.js` | Modal creation, overlay management, toggle action |
| `/frontend/js/components/modal-keys.js` | Modal key registry (createModalKeys) |
| `/frontend/js/components/modal-behaviors.js` | Default modal handlers (Escape, Enter, Tab, etc.) |
| `/frontend/js/app.js` | Keyboard init, zone registration, shortcut loading |
| `/frontend/js/state.js` | State store including activeZone |
| `/frontend/js/core/extensions.js` | Extension API surface |
| `/frontend/js/components/context-menu.js` | Menu integration (setContextMenuOpenFn) |
| `/frontend/js/extensions/drag.js` | Key interceptor example |
| `/frontend/js/extensions/drag_create.js` | Key interceptor example |
| `/frontend/js/interaction/drag.js` | Fallback drag handler |
| `/test/unit/keyboard.test.js` | Zone matching tests, mirror tests |

---

## 13. INITIALIZATION SEQUENCE

1. **app.js::init()**
   - Calls `initState()` - sets up state including `activeZone: 'mainView'`
   - Calls `loadData()` - loads settings with saved shortcuts
   - Calls `initKeyboard()`:
     - Loads shortcuts from settings or defaults
     - Registers zones: mainView, sidebar, sidebar/calendarList, sidebar/searchPanel
     - Calls `keyboard.init(shortcuts)`:
       - Applies user overrides to actions
       - Calls `rebuildLookup()`
       - Attaches keydown (capture) and focusin listeners
       - Subscribes to activeZone changes
       - Sets `initialized = true`
   - Calls `loadAllExtensions()`:
     - Each extension's activate() runs
     - Extensions can call `registerAction()`, `registerZone()`, `registerView()`, etc.
     - After `initialized = true`, these trigger `rebuildLookup()`
   - Calls `checkShortcutCollisions()` - warns about conflicts
   - Calls `initUI()` - creates header and sidebar

2. **Modal open (during app lifetime)**
   - `openModal(opts)` called
   - Creates modal-keys registry
   - Registers default handlers
   - Emits popup:created (extensions can add more handlers)
   - Sets up modal's keydown listener
   - If toggleAction specified, sets up capture-phase listener
   - Sets up overlay click handlers

3. **On keypress**
   - handleKeyDown runs through dispatch chain
   - handleFocusIn updates activeZone

---

## 14. LOGGING OPPORTUNITIES FOR INSTRUMENTATION

### 14.1 Zone Switching
- activeZone changes (log old → new)
- Zone element queries (found/missing)
- Zone registration (on init and by extensions)

### 14.2 Key Events
- Raw event: key, modifiers, target
- Combo conversion result
- Capture mode state
- Modal overlay state
- Context menu state
- Interceptor results (consumed/passed)
- Text input special handling
- Zone matching results
- Matched actions (handlers called)
- preventDefault/stopPropagation calls

### 14.3 Shortcut Management
- Action registration
- Shortcut add/remove/reset operations
- Lookup rebuild timing
- Collision detection results

### 14.4 Modal Lifecycle
- openModal entry/exit
- Handler registration
- Key dispatch inside modal
- tryClose vs close
- toggleAction intercept

### 14.5 Performance Points
- rebuildLookup frequency
- Zone element queries frequency
- Handler execution timing
- Modal key dispatch overhead

