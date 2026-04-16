# Calendorio -- Implementation Plan (Plan H)

See also: `guidelines_B` (persistent design principles), `plan` (original feature spec).

## What was done (Plans B → G)

### Phase 1 -- Complete

- Project scaffold (Electron + vanilla JS, no build step)
- Storage layer (atomic writes, file locking, trash/recycle bin, file watching)
- Reactive state store (subscribe/set, batch updates)
- Core utilities (time-calc 2-of-3 resolution, overlap column-packing, date math)
- All time-grid views: week, day, N-day (configurable 1-14), month (grid + event indicators)
- Header bar (date nav, view switcher, today button, settings button)
- Event dialog (create/edit, 2-of-3 radio, color picker, group selector, copy, discard confirmation)
- Custom time-picker (keyboard-navigable, digit entry, scroll wheel, arrow/shift/ctrl modifiers)
- Color picker (hex, palette, recent, native, inherit-from-group)
- Group panel (tree, visibility toggles, create/edit/delete, color dots)
- Drag interaction (move, resize top/bottom, 15-min snap, cross-day)
- Keyboard shortcut system (40 actions, 6 categories, customization dialog, persistent overrides)
- Event selection (keyboard nav, multi-select with Ctrl+click, all-segment highlight)
- Break event splitting (segments with connectors, correct overlap columns)
- Recurrence engine (daily/weekly/monthly/yearly, interval, days_of_week, exceptions, 12 tests)
- Sync notification banner
- Responsive sidebar collapse

### Phase 2 -- Partially complete

- Search (live sidebar search, result highlighting, regex toggle)
- Uncertain/maybe event modifier (SVG wobbly filter)
- Background/theme event modifier (transparent overlay)
- Right-click context menu (event: edit/duplicate/delete, slot: new event)
- Enhanced keyboard navigation (Tab same-day cycling, scroll-into-view)
- Today line in time gutter (red badge with current time)
- Input validation (time fields, recurrence rules)
- Configurable N-day count (input in header, persisted)
- Settings dialog (week start day, time format, day start hour, quick edit step, N-day count)
- Saved views (named view presets dropdown)
- Trash panel (restore, permanently delete)

### Code quality (Plan G)

- Shared time-grid-view factory (~180 lines of duplication removed)
- Shared modal manager (overlay, Escape, draggable, onBeforeClose)
- Shared color utilities (getContrastColor, darken, DEFAULT_COLOR)
- Event dialog decomposition (555 → 530 lines, 9 focused helper functions)
- Dead code removal

### Test coverage

- 41 unit tests (time-calc: 20, overlap: 9, recurrence: 12)

## What's left

### Not yet started (from guidelines_B)

- [ ] **Guideline 8**: Searchable GUIs (filter+highlight in shortcuts dialog, group panel, saved views, etc.)
- [ ] **Guideline 16**: Occurrence number placeholder (`%d`) in recurrence titles
  - `%d` in event title → replaced with 1-based occurrence index during expansion
  - Recurrence rule gains `starting_index` field (default 1)
  - "Apply changes from this occurrence onward" (fork) sets `starting_index` to the split point's index
  - Fork dialog shows `starting_index` for user adjustment
- [ ] **Guideline 9**: RTL language support (per-element, based on first character)
- [ ] **Guideline 10-12**: Copy day / copy week / copy event (+ templates)
- [ ] **Guideline 13**: Undo/redo (CTRL+Z, persistent stack, toast notifications)
- [ ] **Guideline 25**: Command palette (Ctrl+Shift+P, fuzzy-find actions by name)
- [ ] **Guideline 26**: Extension system (plugin API, move core features to extensions)
- [ ] Config file (default timezone, auto-detection, data directory path)
- [ ] Tags system (hash-tag parsing, sidebar toggles, highlight mode)
- [ ] Calendar/account selector + Gmail integration
- [ ] Advanced grouping (PowerPoint-style linked events)

## Current step: Refactor for guidelines 8 and 25

### Goal

Restructure the codebase so that:
1. **app.js stops being a god object** (currently 872 lines doing everything)
2. A **central event bus** enables loose coupling between components
3. An **extension API** lets plugins register actions, context menu items, views, and UI panels
4. A **searchable list utility** makes it trivial to add filtering to any list-based GUI

This is prep work -- we're not building the full extension system yet, just making the architecture ready for it.

### Refactor plan

#### Step 1: Event bus (`util/event-bus.js`)

Create a simple pub/sub event bus (separate from state.js which handles data):

```
const bus = createEventBus()
bus.on('contextMenu:opening', ({ x, y, target, items }) => { ... })
bus.on('view:rendered', ({ viewType, container }) => { ... })
bus.emit('event:created', { event })
```

Lifecycle events to support:
- `event:created`, `event:updated`, `event:deleted`, `event:restored`
- `view:rendered`, `view:destroyed`
- `contextMenu:opening` (extensions can append items)
- `dialog:opened`, `dialog:closed`
- `selection:changed`
- `search:performed`

#### Step 2: Break up app.js

Split app.js into focused modules:

- **`core/app-core.js`** (~100 lines) -- Init, load data, mount components, subscribe to state. The "main" that wires everything.
- **`core/selection.js`** (~60 lines) -- Selected/multi-selected event management, highlight logic.
- **`core/view-manager.js`** (~80 lines) -- View registry, renderView(), refreshView(), view switching. Extensions can register new view types.
- **`core/context-menu-handler.js`** (~100 lines) -- Builds context menu items for events and time slots. Extensions can add items via the bus.
- **`actions/navigation.js`** -- Navigation action handlers (today, prev, next, prev-day, next-day).
- **`actions/event-actions.js`** -- Event CRUD action handlers (create, edit, delete, duplicate).
- **`actions/quick-edit.js`** -- Quick-edit action handlers (move, extend, shrink, change day).
- **`actions/ui-actions.js`** -- UI toggle handlers (sidebar, search, settings, shortcuts, trash).

Each action module exports a `register(keyboard, deps)` function that registers its actions. `deps` provides access to what they need (state, storage, bus, viewManager, etc.) without importing app.js.

#### Step 3: Extension API (`core/extensions.js`)

A lightweight registry that extensions interact with:

```js
// What an extension looks like:
export function activate(calendar) {
  calendar.registerAction('myAction', { ... })
  calendar.addContextMenuItem('event', { label: 'My Action', action: ... })
  calendar.on('event:created', (e) => { ... })
}
```

The `calendar` object (the extension API) wraps:
- `keyboard` (registerAction, removeAction)
- `bus` (on, off, emit)
- `state` (get, subscribe -- read-only for extensions)
- `storage` (read operations, write with permission)
- `viewManager` (registerView)
- `addContextMenuItem(context, item)` -- adds items to context menus
- `addSidebarPanel(opts)` -- adds custom sidebar sections

Built-in "features" that are already extension-shaped and can be migrated later:
- Context menu (edit/duplicate/delete) → extension
- Copy event → extension
- Search panel → extension
- Trash panel → extension
- Saved views → extension

We don't move them yet -- just make the API ready so they *could* be extensions.

#### Step 4: Searchable list utility (`util/searchable-list.js`)

A reusable function for guideline 8:

```js
createSearchableList({
  container,           // where to mount
  items,               // array of { id, label, ... }
  renderItem(item),    // returns DOM element
  matchItem(item, q),  // returns true/false
  onFilter(matches),   // callback after filtering
  placeholder,         // search input placeholder
})
```

Features:
- Real-time filtering on each keystroke (no Enter needed)
- Ctrl+F focuses the search box
- "No results" message when nothing matches
- `<mark>` highlight on matching text
- Returns `{ update(newItems), focus(), clear() }`

Then apply it to:
- **Shortcuts dialog** -- filter actions by name/category/shortcut
- **Group panel** -- filter groups by name
- **Saved views dropdown** -- filter views by name
- **(Later) Command palette** -- this is essentially a searchable action list

### File structure after refactor

```
frontend/js/
  app.js              → core/app-core.js  (slim init)
  state.js            (unchanged)
  keyboard.js         (unchanged, but actions registered externally)
  storage.js          (unchanged)

  core/                     (NEW)
    app-core.js             (init, mount, wire)
    selection.js            (event selection logic)
    view-manager.js         (view registry + render/refresh)
    context-menu-handler.js (context menu building)
    extensions.js           (extension API + loader)

  actions/                  (NEW)
    navigation.js           (nav action handlers)
    event-actions.js        (CRUD action handlers)
    quick-edit.js           (quick-edit action handlers)
    ui-actions.js           (UI toggle handlers)

  util/
    event-bus.js            (NEW)
    searchable-list.js      (NEW)
    ... (existing utils unchanged)

  views/        (unchanged)
  components/   (unchanged, but dialogs gain search via searchable-list)
  interaction/  (unchanged)
```

### Implementation order

1. Create `util/event-bus.js` (small, no dependencies)
2. Create `util/searchable-list.js` (small, no dependencies)
3. Extract `core/selection.js` from app.js
4. Extract `core/view-manager.js` from app.js
5. Extract `core/context-menu-handler.js` from app.js
6. Extract action modules (`actions/*.js`) from app.js
7. Create `core/extensions.js` (the API surface)
8. Rewrite app.js → `core/app-core.js` (slim orchestrator, loads everything)
9. Update `index.html` to point to new entry
10. Apply searchable-list to shortcuts dialog
11. Apply searchable-list to group panel
12. Verify all existing features still work

### What we're NOT doing in this refactor

- Not moving any existing features to extensions yet (that's a follow-up)
- Not building the command palette yet (follow-up, uses searchable-list + action registry)
- Not adding extension loading from files yet (just the API shape)
- Not changing the data model, storage format, or state shape

## Architecture

Same as Plan G. Electron (PC) + Capacitor (Android, later). Storage abstraction. No server.

## Project Structure

```
calendar-app/
  package.json          main.js          preload.js        vitest.config.js

  frontend/
    index.html
    css/
      main.css          calendar.css     components.css     mobile.css
    js/
      app.js → core/app-core.js
      storage.js       state.js           keyboard.js
      core/
        app-core.js         (NEW: slim init + wiring)
        selection.js        (NEW: extracted from app.js)
        view-manager.js     (NEW: extracted from app.js)
        context-menu-handler.js  (NEW: extracted from app.js)
        extensions.js       (NEW: extension API)
      actions/
        navigation.js       (NEW: extracted from app.js)
        event-actions.js    (NEW: extracted from app.js)
        quick-edit.js       (NEW: extracted from app.js)
        ui-actions.js       (NEW: extracted from app.js)
      views/
        time-grid-view.js   week.js   day.js   nday.js   month.js
      components/
        modal.js         context-menu.js  time-grid.js     day-column.js
        event-block.js   event-dialog.js  color-picker.js  group-panel.js
        header-bar.js    shortcuts-dialog.js  time-picker.js
        search-panel.js  settings-dialog.js   trash-panel.js
        saved-views.js
      interaction/
        drag.js
      util/
        event-bus.js        (NEW)
        searchable-list.js  (NEW)
        color.js         date.js          time-calc.js     overlap.js
        dom.js           recurrence.js

  test/
    time-calc.test.js    overlap.test.js  recurrence.test.js

  data/
    events.json          groups.json      settings.json
    deleted/
      events.json        groups.json
```

## Keyboard Shortcuts

Same as Plan G (40 actions). No new shortcuts in this refactor.

## Verification

1. `npm test` -- 41 unit tests still pass
2. `npm start` -- app launches, all views work
3. All context menu actions work (edit, duplicate, delete, new event)
4. All keyboard shortcuts work (navigation, views, event actions, quick edit, UI)
5. Search panel works (live search, result highlighting, regex)
6. Settings dialog works
7. Trash panel works (restore, permanently delete)
8. Saved views work
9. Shortcuts dialog has search/filter (NEW)
10. Group panel has search/filter (NEW)
11. Ctrl+F focuses search in open dialogs (NEW)
