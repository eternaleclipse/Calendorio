# Calendar App -- Refactoring Plan (Plan J)

## Context

This plan captures Session 9 refactoring decisions.
It does NOT replace Plan C — Plan C remains the architectural reference.
This plan focuses on code organization, constants extraction, CSS splitting,
extension infrastructure improvements, and a few new features.

## Extension Groups

Two larger grouped refactors are tagged for reference:

- **(#1)** = `refresh_watcher` extension — file watcher + sync banner
- **(#2)** = `event_modifiers` extension — wobbly/transparent event rendering + `extra_data` on events

---

## Batch 1 — `calendar-app/consts.js` (CommonJS)

**New file.** Constants shared by `main.js` and `preload.js`.

```js
const path = require('path');
const os = require('os');

// Config path candidates, tried in order (nano-style):
//   ~/.calendorio.config.json
//   $XDG_CONFIG_HOME/calendorio/config.json   (if XDG_CONFIG_HOME is set)
//   ~/.config/calendorio/config.json
function getConfigCandidates() {
  const home = os.homedir();
  const candidates = [
    path.join(home, '.calendorio.config.json'),
    path.join(home, '.config', 'calendorio', 'config.json'),
  ];
  if (process.env.XDG_CONFIG_HOME) {
    candidates.splice(1, 0,
      path.join(process.env.XDG_CONFIG_HOME, 'calendorio', 'config.json')
    );
  }
  return candidates;
}

const DATA_DIR_ENV_VAR = 'CALENDAR_DATA_DIR';

function getDefaultDataDir() {
  return path.join(os.homedir(), '.calendorio', 'data');
}

function getDefaultInitialConfig() {
  return {
    data_dir: getDefaultDataDir(),
    default_timezone: 'auto',
  };
}

const SEED_FILES = {
  'events.json':         '{"events":[],"version":1}',
  'groups.json':         '{"groups":[],"version":1}',
  'settings.json':       '{"week_start_day":0,"default_view":"week","day_start_hour":7,"time_format":"24h","saved_colors":[],"recent_colors":[],"version":1}',
  'deleted/events.json': '{"events":[],"version":1}',
  'deleted/groups.json': '{"groups":[],"version":1}',
};

const DATA_FILES_TO_WATCH = ['events.json', 'groups.json', 'settings.json'];

module.exports = {
  getConfigCandidates,
  DATA_DIR_ENV_VAR,
  getDefaultDataDir,
  getDefaultInitialConfig,
  SEED_FILES,
  DATA_FILES_TO_WATCH,
};
```

---

## Batch 2 — `main.js` — Nano-style config lookup

`readConfig()` iterates `getConfigCandidates()` and returns the first file that exists.

```js
const { getConfigCandidates } = require('./consts');

function readConfig() {
  for (const candidate of getConfigCandidates()) {
    try {
      if (fs.existsSync(candidate)) return JSON.parse(fs.readFileSync(candidate, 'utf-8'));
    } catch (e) { /* skip */ }
  }
  return {};
}
```

---

## Batch 3 — `calendar-app/lock.js` (new file)

Extract lock operations from `preload.js` into their own module.

```js
// calendar-app/lock.js  (CommonJS)
const fs = require('fs');
const openFds = {};

function acquireLock(filePath) { ... }
function releaseLock(filePath) { ... }

module.exports = { acquireLock, releaseLock };
```

`preload.js` replaces inline lock code with `require('./lock')`.

---

## Batch 4 — `preload.js` refactor

### 4a. Use `consts.js`
Replace all inline constants with imports from `calendar-app/consts.js`:
- Config candidates
- `CALENDAR_DATA_DIR` env var name
- Default data dir
- Default initial config
- Seed files
- Files to watch

### 4b. Use `lock.js`
`require('./lock')` and use its `acquireLock`, `releaseLock`.

### 4c. Extract `startWatching` into an exposed API (#1)
`startWatching()` stays in `preload.js` as an internal function, but:
- Is **NOT** auto-called when `onFileChanged` is registered anymore.
- Is exposed via `storageBackend.startWatching()` so the extension can trigger it.

`onFileChanged` becomes a pure callback registration.

### 4d. Expose platform + watched file list
```js
storageBackend.getPlatform = () => process.platform;   // 'linux', 'darwin', 'win32', ...
storageBackend.startWatching = () => startWatching();
storageBackend.getWatchedFiles = () => DATA_FILES_TO_WATCH; // from consts
```

---

## Batch 5 — `frontend/js/consts.js` (ES module, new file)

Constants moved from `storage.js`:
- `VERSION`
- `DATA_FILES`
- `INITIAL_DATA` (factories)
- `DEFAULT_EVENT` (default fields for `createEvent`)
- `DEFAULT_GROUP` (default fields for `createGroup`)

```js
export const VERSION = 1;

export const DATA_FILES = {
  events:        'events.json',
  groups:        'groups.json',
  settings:      'settings.json',
  deletedEvents: 'deleted/events.json',
  deletedGroups: 'deleted/groups.json',
  templates:     'templates.json',
};

export const INITIAL_DATA = {
  events:        () => ({ events: [], version: VERSION }),
  groups:        () => ({ groups: [], version: VERSION }),
  settings:      () => ({ week_start_day: 0, default_view: 'week', ... version: VERSION }),
  deletedEvents: () => ({ events: [], version: VERSION }),
  deletedGroups: () => ({ groups: [], version: VERSION }),
  templates:     () => ({ templates: { events: [], days: [], weeks: [] }, version: VERSION }),
};

export const DEFAULT_EVENT = {
  title: '',
  group_id: null,
  start: null, end: null, duration_minutes: null,
  defined_by: ['start', 'duration'],
  start_tz: null, end_tz: null,
  all_day: false, color: null,
  description: '',
  location: null, web_link: null,
  reminders: null, recurrence: null,
  group_event_id: null,
  is_break: false,
  multi_day_display: 'inline',
  extra_data: {},    // extensible by extensions — see #2
};

export const DEFAULT_GROUP = {
  name: 'New Group',
  parent_id: null,
  path: '',
  default_color: '#4a9eff',
  default_reminders: null,
  sort_order: 0,
  visible: true,
};
```

---

## Batch 6 — `storage.js` split

### 6a. `frontend/js/storage/event-ops.js`
Move from `storage.js`:
- `createEvent`, `addEvent`, `updateEvent`, `deleteEvent`, `restoreEvent`, `permanentlyDeleteEvent`
- Private helpers: `generateId`, `nowISO`, `loadEvents`, `saveEvents`, `loadDeletedEvents`, `saveDeletedEvents`
- Bus hook emissions already present on these operations

### 6b. `frontend/js/storage/group-ops.js`
Move from `storage.js`:
- `createGroup`, `addGroup`, `updateGroup`, `deleteGroup`, `restoreGroup`, `toggleGroupVisibility`
- Private helpers: `computeGroupPath`, `recomputePaths`, `collectDescendants`
- Add bus hooks: `group:created`, `group:willUpdate`, `group:updated`, `group:willDelete`, `group:deleted`, `group:restored`

### 6c. `storage.js` becomes orchestrator
Imports and re-exports from `event-ops.js`, `group-ops.js`.
Keeps: `init`, `load`, typed savers/loaders, generic `readDataFile`/`writeDataFile`, `onExternalChange`.
Also adds: `startWatching()` wrapper (calls `storageBackend.startWatching()`).
Imports constants from `consts.js`.

---

## Batch 7 — CSS split

### File structure

```
frontend/css/
  main.css                       ← base: variables, reset, layout + @imports below
  calendar.css                   ← @import entry for calendar/ subfolder
  components.css                 ← @import entry for components/ subfolder
  mobile.css                     ← unchanged (small; stays as one file)

  calendar/
    time-grid.css                ← .time-grid, .time-gutter, .now-line, .hour-line, ...
    day-header.css               ← .day-header, .all-day-row, .sticky-header-group, ...
    event-block.css              ← .event-block and all its states/modifiers
    month.css                    ← .month-view-container, .month-grid, .month-day-cell, ...

  components/
    header-bar.css               ← .header-bar, nav-group, view-group, nday-btn, ...
    saved-views.css              ← .saved-views-*
    buttons.css                  ← .btn, .btn-primary, .btn-danger, .btn-icon
    modal.css                    ← .modal-overlay, .modal, .modal-titlebar, ...
    forms.css                    ← .form-group, .form-row, .form-check, .radio-group, ...
    color-picker.css             ← .color-picker, .color-swatch, ...
    time-picker.css              ← .time-picker, .tp-segment, ...
    recurrence.css               ← .recurrence-group, .recurrence-row, ...
    sidebar.css                  ← .group-panel-*, .group-item, .group-list, ...
    search-panel.css             ← .search-panel, .search-input, .search-result-*, ...
    trash-panel.css              ← .trash-*, ...
    context-menu.css             ← .context-menu, .context-menu-item, ...
    sync-banner.css              ← .sync-banner (kept here; extension can inline if it prefers)
    shortcuts.css                ← .shortcuts-modal, .shortcut-row, ...
    command-palette.css          ← .palette-*, ...
    searchable-list.css          ← .searchable-list-*, ...
    toast.css                    ← #toast-container, .toast, ...
    selection.css                ← .event-block.selected, .event-block.multi-selected, ...
```

### Entry points

`main.css` — add at the bottom (after all rules):
```css
@import url('./calendar.css');
@import url('./components.css');
@import url('./mobile.css');
```

`calendar.css`:
```css
@import url('./calendar/time-grid.css');
@import url('./calendar/day-header.css');
@import url('./calendar/event-block.css');
@import url('./calendar/month.css');
```

`components.css`:
```css
@import url('./components/header-bar.css');
@import url('./components/saved-views.css');
/* ... all others ... */
```

---

## Batch 8 — `index.html` cleanup

### 8a. Single CSS link
```html
<link rel="stylesheet" href="css/main.css">
```
Remove the other 3 `<link>` tags.

### 8b. Platform class on `<html>` (set by app.js at init)
```js
document.documentElement.dataset.platform =
  window.storageBackend?.getPlatform() ?? 'unknown';
```
CSS can then use `[data-platform="linux"] .x { ... }` for platform-specific styles.

### 8c. Remove `<div id="sync-banner">` (#1)
The `refresh_watcher` extension creates and inserts this at runtime.

### 8d. Remove SVG filter (#2)
The `event_modifiers` extension injects the SVG filter at runtime.

### Resulting `index.html` (target)
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Calendorio</title>
  <link rel="stylesheet" href="css/main.css">
</head>
<body>
  <div id="app">
    <header id="header-bar"></header>
    <div id="main-layout">
      <aside id="group-panel" class="sidebar"></aside>
      <main id="calendar-container"></main>
    </div>
  </div>
  <div id="modal-overlay" class="modal-overlay hidden"></div>
  <script type="module" src="js/app.js"></script>
</body>
</html>
```

---

## Batch 9 — `refresh_watcher` extension (#1)

**New file:** `frontend/js/extensions/refresh_watcher.js`

Responsibilities:
- Call `calendar.startWatching()` on activate
- Register `calendar.onExternalChange(file => ...)` callback
- Create and inject the sync-banner DOM into `#app` (before `#header-bar`)
- Handle "Refresh" button: call `calendar.reloadData()` then `doRenderView` (via bus event)
- Handle "Dismiss" button

**Extension API additions needed in `extensions.js`:**
```js
startWatching: () => storage.startWatching(),
onExternalChange: (cb) => storage.onExternalChange(cb),
removeExternalChangeListener: (cb) => storage.removeExternalChangeListener(cb),
```

---

## Batch 10 — `event_modifiers` extension (#2)

### 10a. `extra_data` in event model

Add `extra_data: {}` to `DEFAULT_EVENT` in `consts.js` (done in Batch 5).
Extensions store their data under their own namespace key:
```json
{
  "extra_data": {
    "event_modifiers": { "uncertain": true, "background": false }
  }
}
```

Rules:
- `extra_data` is optional in stored events. Extensions must handle its absence gracefully.
- Extensions should not read other extensions' `extra_data` keys.
- The core app ignores `extra_data` — it passes it through `createEvent`/`updateEvent` untouched.

Note: `is_break` stays top-level (it affects time calculation — it's genuinely core).
Note: `location` and `web_link` stay top-level for now (deferred to a later phase).

### 10b. Extension file

**New file:** `frontend/js/extensions/event_modifiers.js`

Responsibilities:
- On `activate`:
  - Inject SVG filter DOM (currently in `index.html`) into `<body>`
  - Hook onto event block rendering to add CSS classes from `extra_data.event_modifiers`
- `uncertain: true` → add class `uncertain` → CSS uses `#wobbly-edge` filter
- `background: true` → add class `background-event` → CSS uses transparent styling

**Rendering hook:** `event-block.js` currently applies CSS classes from event data directly.
The extension can listen on a new bus event `eventBlock:render` emitted by `event-block.js`:
```js
bus.emit('eventBlock:render', { element, event });
```
The extension listens and adds its classes.

Alternatively, the extension registers a renderer hook via:
```js
calendar.addEventBlockDecorator((element, event) => {
  const mods = event.extra_data?.event_modifiers ?? {};
  if (mods.uncertain)  element.classList.add('uncertain');
  if (mods.background) element.classList.add('background-event');
});
```

**Extension API additions needed in `extensions.js`:**
```js
addEventBlockDecorator: (fn) => eventBlockDecorators.push(fn),
```

`event-block.js` calls all registered decorators after building the element.

---

## Batch 11 — `app.js` refactor

### 11a. Extension registry — `extensions.json` in data directory

**New data file:** `{dataDir}/extensions.json`
Seeded by `preload.js` on first run (added to `SEED_FILES` in `consts.js`):
```json
{
  "version": 1,
  "extensions": [
    "undo",
    "command_palette",
    "templates",
    "refresh_watcher",
    "event_modifiers"
  ]
}
```

Each entry is either:
- A **name** (`"undo"`) → resolves to the built-in `frontend/js/extensions/{name}.js`
- A **relative path** (`"./my_ext.js"`) → resolved relative to the data directory, loaded as a `file://` URL
- An **absolute path** (`"/home/user/my_ext.js"`) → loaded as a `file://` URL

**`preload.js`** reads `extensions.json` and exposes resolved `file://` URLs:
```js
storageBackend.getExtensionUrls = () => {
  // reads extensions.json, resolves names→app-relative, paths→data-dir-relative
  // returns: [{ entry, url }]
  // named 'undo' → 'file:///path/to/app/frontend/js/extensions/undo.js'
  // './foo.js'  → 'file:///path/to/dataDir/foo.js'
};
```

**`app.js`** calls `storageBackend.getExtensionUrls()`, then dynamically `import(url)` each in order.
On failure: collect errors, then show a toast (or modal if many failures):
> "Failed to load extensions: [X, Y]. Continuing without them."
> (Log full errors to console with the data dir path for reference)

Users add their own extensions by editing `extensions.json` in the data directory.

### 11b. `searchPanel` → extension

Remove `searchPanel` from `app.js`.

**New file:** `frontend/js/extensions/search_panel.js` (or integrate into existing search)

New extension API:
```js
registerSidebarPanel: (element, opts = {}) => {
  // Inserts element into #group-panel at the correct position
  // opts: { position: 'top' | 'bottom', id: string }
},
```

The search panel extension calls `calendar.registerSidebarPanel(panel)` on activate.

### 11c. `reloadAndRefresh` → emit bus event

After completing, `reloadAndRefresh` emits:
```js
bus.emit('data:reloaded', { events, groups, settings });
```
Extensions needing to refresh their caches listen on `data:reloaded`.
(The existing `data:reload` bus event triggers a reload; `data:reloaded` signals it completed.)

### 11d. `viewCallbacks` → `frontend/js/core/view-callbacks.js`

Extract the `viewCallbacks` object into a factory function:
```js
// view-callbacks.js
export function createViewCallbacks({ reloadAndRefresh, selectEvent, renderView }) {
  return {
    onEventClick: ...,
    onSlotClick: ...,
    onAllDayClick: ...,
    onFreeScrollNavigate: ...,
    _reloadAndRefresh: reloadAndRefresh,
  };
}
```
`app.js` imports and calls `createViewCallbacks(deps)`.

### 11e. Two separate "last view / last date" settings

In `settings.json`, use two independent flags:
- `save_last_view: true` (default ON) — restore the last used view type (day/week/month/nday)
- `save_last_date: false` (default OFF) — restore the last viewed date

In `app.js`:
```js
const restoredView = s.save_last_view && s.last_view ? s.last_view : (s.default_view || 'week');
const restoredDate = s.save_last_date && s.last_date ? new Date(s.last_date) : new Date();
```

`persistLastView` becomes two separate subscribers (or one that checks each flag independently):
```js
state.subscribe('currentView', () => {
  if (!state.get('settings')?.save_last_view) return;
  // persist last_view
});
state.subscribe('currentDate', () => {
  if (!state.get('settings')?.save_last_date) return;
  // persist last_date
});
```

Add both settings to the settings dialog UI (under "Startup" or "Behavior" section).

---

## Batch 12 — `keyboard.js` improvements

### 12a. Ctrl / Meta split

```js
if (e.ctrlKey) parts.push('Ctrl');
if (e.metaKey) parts.push('Meta');
```

(Previously they shared `'Ctrl'`. Now `Meta+A` is distinct from `Ctrl+A`.)

Update `formatCombo` to add `'Meta'` → `'⌘'` (or similar symbol).

**Note**: Existing saved shortcuts using `'Ctrl'` remain valid. `Meta` combos are new.

### 12b. Collision detection

When `rebuildLookup()` runs, detect combos mapped to 2+ actions:
```js
function detectCollisions() {
  const collisions = [];
  for (const [combo, actionIds] of comboToActions) {
    if (actionIds.length > 1) collisions.push({ combo, actionIds });
  }
  return collisions;
}
```

Expose via `keyboard.getCollisions()`.

The shortcuts dialog displays a warning badge (e.g., `⚠`) next to any shortcut involved in a collision. Optionally show a toast on `init` if collisions exist.

### 12c. Undo for shortcut operations

Internal undo stack for the shortcuts dialog (separate from the app-wide CTRL+Z undo):
```js
const shortcutHistory = []; // stack of { type, actionId, combo, snapshot }

function undoShortcutChange() {
  const last = shortcutHistory.pop();
  if (!last) return;
  // reverse the operation
}
```

Operations pushed to history: `addShortcut`, `removeShortcut`, `resetAction`, `resetAll`.

Triggered by `Ctrl+Z` (or `Ctrl+U`) **only when the shortcuts dialog is focused**.
The dialog renders an "Undo" button that calls `keyboard.undoShortcutChange()`.

---

## Batch 13 — `extensions.js` API surface additions (summary)

All new extension API methods needed:

```js
// Platform
getPlatform: () => storageBackend.getPlatform?.(),

// File watching (#1)
startWatching: () => storage.startWatching(),
onExternalChange: (cb) => storage.onExternalChange(cb),
removeExternalChangeListener: (cb) => storage.removeExternalChangeListener(cb),

// Event block rendering (#2)
addEventBlockDecorator: (fn) => { eventBlockDecorators.push(fn); },

// Sidebar panels
registerSidebarPanel: (element, opts) => { /* inject into #group-panel */ },

// Storage (additions)
updateEvent: (id, changes) => storage.updateEvent(id, changes),
addGroup: (overrides) => storage.addGroup(overrides),
updateGroup: (id, changes) => storage.updateGroup(id, changes),
deleteGroup: (id) => storage.deleteGroup(id),
```

Also expose the `data:reloaded` bus event in the documentation comment.

---

## Open Questions / Decisions Deferred

1. **`location`/`web_link` as extension**: These exist in `createEvent` today.
   Moving them to `extra_data.location` is deferred — it's a data model migration.
   Leave as top-level fields for now; revisit when implementing the location UI.

2. **Extension scanning (fully dynamic)**: The manifest approach (`extensions/index.js`) is
   explicit and requires editing one file to add an extension. A truly dynamic approach
   (scan `extensions/` directory) needs a backend API and is deferred.

3. **Degraded mode on extension failure**: The "continue without them / exit" prompt is
   specified but the exact UI (toast vs modal) can be decided during implementation.

4. **`state.js`**: No changes planned. The user noted ambiguity; leave as-is.

---

## Files Created / Modified

### New files
```
calendar-app/consts.js
calendar-app/lock.js
frontend/js/consts.js
frontend/js/storage/event-ops.js
frontend/js/storage/group-ops.js
frontend/js/extensions/refresh_watcher.js
frontend/js/extensions/event_modifiers.js
frontend/js/extensions/index.js
frontend/js/extensions/search_panel.js
frontend/js/core/view-callbacks.js
frontend/js/util/dep-solver.js          (if dependency resolution becomes complex)

frontend/css/calendar/time-grid.css
frontend/css/calendar/day-header.css
frontend/css/calendar/event-block.css
frontend/css/calendar/month.css
frontend/css/components/header-bar.css
frontend/css/components/saved-views.css
frontend/css/components/buttons.css
frontend/css/components/modal.css
frontend/css/components/forms.css
frontend/css/components/color-picker.css
frontend/css/components/time-picker.css
frontend/css/components/recurrence.css
frontend/css/components/sidebar.css
frontend/css/components/search-panel.css
frontend/css/components/trash-panel.css
frontend/css/components/context-menu.css
frontend/css/components/sync-banner.css
frontend/css/components/shortcuts.css
frontend/css/components/command-palette.css
frontend/css/components/searchable-list.css
frontend/css/components/toast.css
frontend/css/components/selection.css
```

### Modified files
```
calendar-app/main.js
calendar-app/preload.js
frontend/index.html
frontend/css/main.css           (add @imports)
frontend/css/calendar.css       (becomes @import entry)
frontend/css/components.css     (becomes @import entry)
frontend/js/app.js
frontend/js/storage.js
frontend/js/keyboard.js
frontend/js/core/extensions.js  (new API methods)
frontend/js/components/event-block.js   (emit eventBlock:render or call decorators)
```

---

## Implementation Order

Dependencies flow top to bottom:

1. `calendar-app/consts.js` + `lock.js`
2. `main.js` update (uses consts)
3. `preload.js` update (uses consts + lock, exposes startWatching/getPlatform)
4. `frontend/js/consts.js` (frontend constants)
5. `storage.js` split (event-ops, group-ops, consts import)
6. CSS split + `index.html` cleanup
7. `extensions.js` API surface additions
8. `refresh_watcher` extension (#1)
9. `event_modifiers` extension (#2) + `event-block.js` decorator support
10. `app.js` refactor (extension manifest, search_panel ext, view-callbacks, settings)
11. `keyboard.js` improvements (independent of above)
