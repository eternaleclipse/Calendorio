# Calendorio Extension API

Each extension is a folder under `frontend/js/extensions/<name>/` containing a `config.json` for metadata and an optional `main.js` that exports `activate(calendar)` — `calendar` is the full API surface.

---

## The Contract

### Folder structure

```
extensions/my-extension/
  config.json    — metadata: name, dependencies, version, etc.
  main.js        — entry point (optional — omit for deps-only extensions like meta_base)
  style.css      — stylesheet (optional — auto-loaded if present)
  helpers.js     — internal modules imported by main.js (optional)
```

### config.json

```json
{
  "name": "My Extension",
  "description": "What it does in one line",
  "version": "1.0.0",
  "minCalendorioVersion": "0.2.0",
  "dependencies": ["undo", "context_menu"],
  "optionalDependencies": ["search_panel"]
}
```

Only `name` is required. All other fields have sensible defaults (`dependencies: []`, `version: "0.0.0"`, etc.).

`minCalendorioVersion` — if set and the running app version is lower, the extension is skipped with a warning. Useful for extensions that rely on API features introduced in a specific release.

### main.js

```js
export function activate(calendar) {
  // everything you do goes here
}
```

- Loaded once at startup.
  - no hot-reload.
- The `calendar` object is all you need.
  - no direct imports from core.

---

## What You Can Do

### 1. React to things — the Bus

The core emits events when things happen; extensions listen.

```js
// Subscribe
calendar.on('event:created', ({ event }) => { ... });

// calendar.on() returns an unsubscribe function — useful for cleanup
const unsubscribe = calendar.on('event:created', myHandler);
unsubscribe();
// or equivalently, if you kept a reference to the handler:
calendar.off('event:created', myHandler);
```

Extensions can also emit their own events on the bus — for other extensions to pick up:

```js
calendar.emit('myExt:somethingHappened', { someData: 123 });
```

**Data events** (fired by storage operations):

| Event | Payload | When |
|---|---|---|
| `event:created` | `{ event }` | After a new event is saved |
| `event:willUpdate` | `{ id, before }` | Before an event is written (useful for capturing old state) |
| `event:updated` | `{ event, before }` | After an event is saved |
| `event:willDelete` | `{ event }` | Before an event is deleted |
| `event:deleted` | `{ eventId, event }` | After an event is moved to trash |
| `event:restored` | `{ event }` | After an event is restored from trash |
| `event:beforeCopy` | `{ source, copyData }` | Emitted by `stripMeta()` (in `util/copy-helpers.js`) before any copy/paste/template/copy-to-day. Listeners may mutate `copyData` to sanitize fields they own (e.g. the `goals` extension strips `extra_data.goals.completions` when `copy_completion_on_paste` is OFF). |
| `calendar:created` | `{ calendar }` | After a new calendar is saved |
| `calendar:willUpdate` | `{ id, before }` | Before a calendar is written |
| `calendar:updated` | `{ calendar, before }` | After a calendar is saved |
| `calendar:willDelete` | `{ calendar }` | Before a calendar is deleted |
| `calendar:deleted` | `{ calendarId, calendar }` | After a calendar is deleted |
| `calendar:restored` | `{ calendar }` | After a calendar is restored |
| `calendar:visibilityChanged` | `{ id, visible, descendants, before }` | After calendar visibility is toggled (`before` maps calId → previous visible state) |

**UI events**:

| Event | Payload | When |
|---|---|---|
| `popup:created` | `{ element, title, keys }` | After any modal/popup is created. `keys` is a modal key registry — call `keys.on(combo, handler)` to add keyboard behaviors to the modal. |
| `popup:closed` | `{ element, title }` | After any modal/popup is closed |
| `contextMenu:opening` | `{ context, items, ...contextData }` | Right before a context menu is shown — mutate `items` |
| `eventDialog:buildFields` | `{ event, formData, isNew, fields }` | Before dialog renders — push `{ id, after, element }` into `fields` to contribute form fields |
| `eventDialog:opened` | `{ event, modal, formData, isNew }` | After the event edit dialog is built, before snapshot. Use for post-render hooks (keyboard handlers, etc.) |
| `eventDialog:saving` | `{ event, changes, modal, formData, isNew, cancelled }` | When Save is clicked, after core fields collected. Set `cancelled = true` to abort the save (dialog stays open). |
| `eventDialog:hamburger` | `{ event, items, closeDialog }` | When the event dialog hamburger menu opens |
| `eventDialog:calendarChanged` | `{ modal, formData }` | When the user changes the calendar in the dialog |
| `calendarDialog:buildFields` | `{ calendar, fields }` | Before calendar dialog renders — push `{ id, after, element }` into `fields` to contribute form fields (core ids: `name`, `parent`, `color`, `font-color`, `duration`) |
| `calendarDialog:opened` | `{ calendar, modal }` | After the calendar dialog is built. Use for post-render hooks (dialog-internal keyboard handlers, etc.) — mirrors `eventDialog:opened`. |
| `calendarDialog:saving` | `{ calendar, changes }` | When Save is clicked, after core fields collected — write extension values into `changes` |

**App lifecycle**:

| Event | Payload | When |
|---|---|---|
| `data:reload` | — | Request a data reload from disk |
| `data:reloaded` | — | Fired after reload completes |
| `navigate` | `{ date, view? }` | Navigate the view to a date, optionally switching view type |
| `viewChange` | `{ view, ndayCount? }` | Switch to a different view (day/nday/week/month), optionally setting N-day count |
| `view:rendered` | `{ viewType, container }` | Fired after a view is rendered — useful for DOM hooks |
| `settings:update` | `{ ...changes }` | Merge changes into settings and persist to disk |

**Undo group signaling** (handled by the `undo` extension, but any extension can emit these):

| Event | Payload |
|---|---|
| `undoGroup:begin` | `{ description }` |
| `undoGroup:end` | `{}` |
| `undo:pause` | — |
| `undo:resume` | — |

`undo:pause` / `undo:resume` temporarily suppress undo recording. Used by the clipboard extension to skip tracking paste operations when `clipboard_in_undo_stack` is OFF.

**Context menu contexts**: `contextMenu:opening` is emitted with different `context` values. Extensions should check the context before adding items.

| Context | Extra payload | Where |
|---|---|---|
| `'event'` | `{ event, recurrenceDate, recurrenceIndex }` | Event block right-click |
| `'slot'` | `{ slotInfo: { day, start } }` | Empty time slot right-click |
| `'day'` | `{ day }` | Day header right-click |
| `'week'` | `{ weekStart }` | Week row right-click |
| `'trash'` | `{ event }` | Trashed event in search results |

**Drag and search hooks** (emitted by drag and search extensions, handled by other extensions):

| Event | Payload | Purpose |
|---|---|---|
| `drag:drop` | `{ eventId, event, mode, snappedDelta, dayDelta, targetColumn, originColumn, handled }` | Emitted before a drag operation is applied. Set `handled = true` to intercept (e.g., storage area cross-panel drops). |
| `search:registerScope` | `{ key, label, hoverText, defaultOn, shortcuts, filter? }` | Register a dynamic search scope checkbox and its toggle shortcut. The optional `filter: (event, active) => boolean` runs for every candidate; `active` is the scope's checked state. Use `!active \|\| predicate` for "filter when ON" semantics (e.g. is_goal) or `active \|\| predicate` for "filter when OFF" (e.g. storage). |

Extensions can also emit their own events — use a namespaced prefix (`myExt:eventName`) to avoid collisions.

---

### 2. Read and watch app state

```js
const events = calendar.getState('events');
const view = calendar.getState('currentView');
const date = calendar.getState('currentDate');

// Access individual settings with fallback defaults
const step = calendar.getSettings('quick_edit_step_minutes', 15);
const boundaryMode = calendar.getSettings('event_nav_boundary_mode', 'jump');

// Get events with recurrences expanded in a date range (no calendar visibility filter)
const expanded = calendar.getExpandedEvents(rangeStart, rangeEnd);
// Same but respecting calendar visibility:
const expanded = calendar.getExpandedEvents(rangeStart, rangeEnd, { includeHidden: false });

// React when state changes
calendar.subscribe('events', (newEvents) => { ... });
calendar.subscribe('currentView', (view) => { ... });
```

**Useful state keys**: `events`, `calendars`, `settings`, `currentDate`, `currentView`, `selectedEventId`, `ndayCount`, `ndayAnchorShift`, `weekAnchorShift`.

**`calendar.getSettings(key, defaultValue)`** — Preferred way to read settings. Returns the setting value or `defaultValue` if not set. Call without arguments to get the full settings object.

Settings consumed by the core and built-in extensions include: `week_start_day`, `time_format`, `day_format`, `date_format_order`, `date_format_sep`, `default_defined_by`, `event_creation_snap_minutes`, `create_to_now_snap_minutes`, `quick_edit_step_minutes`, `quick_edit_shift_move`, `nday_navigation`, `duplicate_suffix_copy`, `duplicate_suffix_text`, `confirm_delete`, `confirm_delete_custom_view`, `event_nav_boundary_mode`, `auto_select_event_on_nav`, `tab_wraps_in_day`, `menu_wrap_navigation`, `description_indicator`, `toast_duration_ms`, `scroll_step_px`, `zoom_hour_height_px`, `search_max_results`, `search_date_range_days`, `search_date_range_recurrence`, `search_include_hidden_calendars`, `undo_age_prompt_minutes`, `undo_persist`, `max_undo_stack`, `user_extensions_dir`, `calendar_sort_case_sensitive`.

**Extension-scoped settings** — stored at `settings.extensions.<ext_name>.<key>`:

```js
// Read a setting in your extension's namespace
const threshold = calendar.getExtensionSetting('threshold', 5);

// Write a setting (saves to disk immediately)
await calendar.setExtensionSetting('threshold', 10);

// Register settings to appear in the Settings dialog (Extensions tab)
calendar.registerSettings('My Extension', [
  { key: 'enabled', label: 'Enable feature', type: 'checkbox', default: true },
  { key: 'threshold', label: 'Threshold', type: 'number', default: 5, min: 1, max: 100 },
  { key: 'mode', label: 'Mode', type: 'select', default: 'auto',
    options: [{ value: 'auto', label: 'Auto' }, { value: 'manual', label: 'Manual' }] },
]);
```

Field types for `registerSettings`: `checkbox`, `number` (with `min`/`max`/`suffix`), `select` (with `options`), `text` (with `placeholder`). These use the same renderer as core settings — collapsible section headers, consistent styling.

---

### 3. Register keyboard actions

Every user-facing operation is a registered action — name, category, default shortcuts, handler. Yours works the same way.

```js
calendar.registerAction('myExt.doThing', {
  name: 'Do Thing',              // shown in command palette and shortcuts dialog
  category: 'My Extension',     // grouping in palette/settings
  description: 'What it does',  // optional, shown as tooltip
  zone: ['mainView'],            // zone(s) where this action fires (default: 'global')
  defaults: ['Ctrl+Shift+T'],   // default keyboard shortcuts (users can remap)
  handler: () => { ... },
});
```

**Zones** control where shortcuts fire. An action with `zone: ['mainView']` only fires when the main calendar view is active, not in the sidebar or storage panel. Use `zone: ['global']` for actions that should fire everywhere (including in text inputs). Zone is always an array. See `design/plan_interaction_zones.md` for the full architecture.

**`mirrorOf`** lets an action inherit shortcuts from another action:

```js
calendar.registerAction('myExt.storageDoThing', {
  name: 'Do Thing (storage)', category: 'My Extension',
  zone: ['storageArea'],
  mirrorOf: 'myExt.doThing',   // inherits shortcuts from myExt.doThing
  handler: () => { ... },       // different handler
});
```

You can also read all registered actions, manage zones, or look up shortcuts:

```js
const byCategory = calendar.getActions();          // Map<category, actions[]>
calendar.fireAction('myExt.doThing');                 // invoke an action's handler by ID
const combos = calendar.getShortcuts('myExt.doThing'); // ['Ctrl+Shift+T'] (current, after user remaps)

// Register a custom interaction zone for your extension's panel
calendar.registerZone('myExtPanel', () => document.querySelector('.my-ext-panel'));
calendar.setActiveZone('myExtPanel');               // explicitly switch active zone
const zones = calendar.getZones();                    // Map<name, HTMLElement>

// Extend a core action to also fire in your extension's zone
calendar.addActionZone('event.edit', 'myExtPanel');  // now event.edit fires in your zone too

// Capture the next keypress (for chord shortcuts like Ctrl+B then T)
calendar.startCapture((combo) => { ... });

// Intercept all keys before the shortcut system (e.g. Escape during drag)
calendar.setExclusiveKeyHandler((e) => { /* return true to consume */ });
calendar.setExclusiveKeyHandler(null); // remove
```

---

### 4. Add context menu items

Add items via `contextMenu:opening`, which fires right before the menu shows — just mutate `items`.

```js
calendar.on('contextMenu:opening', ({ context, event, day, weekStart, recurrenceDate, recurrenceIndex, items }) => {
  if (context === 'event') {
    items.push({ label: 'My Item', action: () => { ... } });
    items.push('separator');
  }
  if (context === 'day') { ... }
  if (context === 'week') { ... }
  if (context === 'slot') { ... }  // empty time slot
});
```

**Item formats:**
- `{ label, action, danger? }` — clickable item
- `{ label, children: [...] }` — sub-menu parent (opens a child menu on hover or ArrowRight; `children` uses the same item formats)
- `'separator'` — horizontal divider

For recurring events, `recurrenceDate` and `recurrenceIndex` are provided alongside `event`.

---

### 5. Mutate calendar data

All data operations go through the API — not direct file access — so bus events fire and everything stays in sync.

```js
// Events
await calendar.addEvent({ title: 'New event', start: '...', ... });
await calendar.updateEvent(id, { title: 'Updated' });
await calendar.deleteEvent(id);   // moves to trash
await calendar.restoreEvent(id);  // restores from trash

// Calendars
await calendar.addCalendar({ name: 'My Calendar', ... });
await calendar.updateCalendar(id, { color: '#ff0000' });
await calendar.deleteCalendar(id);

// Apply a visibility snapshot (saved views restore)
await calendar.applyCalendarVisibilitySnapshot(visibleIds, hiddenIds);

// Force the UI to reload from disk
await calendar.reloadData();
```

**Selection:**

```js
calendar.selectEvent(id);                                  // select an event (clears multi-selection)
calendar.selectEvent(id, { recurrenceDate: '2026-04-18' }); // select a specific occurrence
calendar.selectEvent(id, { addToMulti: true });            // toggle event in/out of multi-selection
calendar.selectEvent(id, { forceAdd: true });              // add one event to multi-selection (never toggles)
calendar.selectEvent(id, { preserveMulti: true });         // set primary without changing multi-selection
calendar.selectEvents(ids);                                // set multi-selection to exactly these IDs
calendar.selectEvents(ids, { append: true });              // add these IDs to existing multi-selection
calendar.getSelectedEvent();                               // returns the selected event object or null
calendar.getVisibleEventsSorted();                         // events in current view, sorted by day then time
calendar.selectNextEvent(opts);                            // next event; first press anchors to "now" if today is in view
calendar.selectPrevEvent(opts);                            // previous event; first press anchors to "now" if today is in view
calendar.getMultiSelectedIds();                            // Set of multi-selected event IDs
calendar.getInitialEvent(direction);                       // "now"-anchored event for first keypress ('next' or 'prev')
calendar.forEachSelected(fn, undoDescription);             // apply async fn(event) to each selected event
```

`selectNextEvent` and `selectPrevEvent` accept the same options as `selectEvent` (`preserveMulti`, `forceAdd`, etc.). When `preserveMulti` or `forceAdd` is set, cross-view jumping is suppressed. `getInitialEvent(direction)` returns the event object (or null) without selecting it — useful for view-navigation auto-select.

`forEachSelected` is the standard way to make an operation multi-selection-aware.
When 2+ events are selected it wraps in an undo group automatically.
It does NOT reload data — call `reloadData()` after.

**Dialogs and context menus:**

```js
calendar.showEventDialog(event, overrides, onSave);        // open the event edit dialog
calendar.showContextMenu(x, y, items, opts);               // show a context menu at (x, y)
calendar.closeContextMenu();                               // close any open context menu
calendar.isContextMenuOpen();                              // check if a context menu is open
```

---

### 6. Wrap operations in an undo group

Wrap multi-step mutations so they undo as a single step:

```js
calendar.beginUndoGroup('Copy day to tomorrow');
try {
  await calendar.addEvent(...);
  await calendar.addEvent(...);
  // ... more mutations
} finally {
  calendar.endUndoGroup();
}
```

(If the undo extension isn't loaded, these calls are harmless.)

---

### 7. Store extension data in files

Read/write files in the app's data directory, with path isolation:

```js
const data = calendar.readDataFile('my-extension/config.json');  // returns parsed JSON or null
await calendar.writeDataFile('my-extension/config.json', { key: 'value' });
```

Paths are relative to the app's data folder; use a subdirectory named after your extension.

---

### 8. Watch for external file changes

Register a callback for externally-detected file changes (e.g. Syncthing):

```js
const handler = () => console.log('files changed externally');
calendar.onExternalChange(handler);

// cleanup if needed
calendar.removeExternalChangeListener(handler);
```

---

### 9. Know what platform you're on

```js
const platform = calendar.getPlatform(); // 'linux' | 'android' | 'browser' | 'unknown'
```

Returns `'browser'` when running via `server.js` in browser mode. Handy for platform-specific UI or notification behavior.

---

### 10. Add UI to the app shell

**Toast notifications** — ephemeral messages in the corner:
```js
calendar.showToast('Something happened!', { type: 'success', duration: 3000 });
// type: 'info' | 'success' | 'warning' | 'error'
```

**Header bar buttons** — inject buttons into the top bar:
```js
const btn = document.createElement('button');
btn.textContent = 'My Button';
btn.addEventListener('click', () => { ... });
calendar.addHeaderWidget({ element: btn });
```

**Sidebar panels** — inject a panel into the left sidebar, above the calendar list:
```js
const wrapper = document.createElement('div');
// ... build your panel DOM ...
calendar.registerSidebarPanel(wrapper);
```

**Right panel** — inject content into the right-side panel (used by storage area):
```js
const wrapper = document.createElement('div');
// ... build your panel DOM ...
calendar.registerRightPanel(wrapper);
calendar.showRightPanel();   // show the panel
calendar.hideRightPanel();   // hide the panel
calendar.toggleRightPanel(); // toggle visibility
calendar.isRightPanelOpen(); // check if visible
```

**Event block decorators** — called after every event block is rendered, for visual customization:
```js
calendar.addEventBlockDecorator((element, event, { color }) => {
  const mods = event.extra_data?.my_ext ?? {};
  if (mods.urgent) element.classList.add('my-ext-urgent');
});
```

---

### 11. Extend the event dialog

Two bus events let you add fields to the event edit dialog:

- **`eventDialog:buildFields`** — fires before the dialog renders. Push `{ id, after, element }` into the `fields` array to contribute a form field. The `after` value is the id of the field your element should appear after (core ids: `title`, `time`, `defined-by`, `description`, `calendar`, `toggles`, `color`, `font-color`, `recurrence`).
- **`eventDialog:saving`** — user clicked Save. Write values from `formData` into `changes`.

```js
calendar.on('eventDialog:buildFields', ({ event, formData, isNew, fields }) => {
  formData.my_field = event?.my_field ?? '';

  const input = document.createElement('input');
  input.value = formData.my_field;
  input.addEventListener('input', () => { formData.my_field = input.value; });

  const group = document.createElement('div');
  group.className = 'form-group';
  group.innerHTML = '<label>My Field</label>';
  group.appendChild(input);

  fields.push({ id: 'my-field', after: 'description', element: group });
});

calendar.on('eventDialog:saving', ({ changes, formData }) => {
  changes.my_field = formData.my_field || null;
});
```

Whatever you put in `changes` will be saved to the event. Use `eventDialog:opened` for post-render hooks like keyboard handlers (it still fires after all fields are rendered).

---

### 12. Register a custom view

```js
calendar.registerView('my-view', (container, callbacks) => {
  // build and mount your view into container
  // callbacks: { onEventClick, onSlotClick, ... }
  return {
    render: () => { ... },    // called to refresh the view
    destroy: () => { ... },   // called when switching away
  };
});
```

(The built-in views — day, nday, week, month — are registered the same way.)

---

## Extension Loading

Loading is **dependency-driven**: `extensions.json` lists root extensions (typically just `["meta_base"]`), and the loader pulls in everything they depend on recursively.

**How it works:**

1. The loader reads `extensions.json` for root names (e.g. `["meta_base"]`).
2. Built-in extensions in `frontend/js/extensions/` are discovered by scanning for subdirectories that contain a `config.json`.
3. Starting from the roots, the loader reads each extension's `config.json` and walks `dependencies` to collect the full load set.
4. Extensions whose `minCalendorioVersion` exceeds the running app version are skipped with a warning.
5. A topological sort determines load order. Tie-breaker: `EXTENSION_LOAD_ORDER` priority in `utils/consts.js`.
6. User extensions (from `extensions.json` paths or `user_extensions_dir`) are appended after built-ins.

**Declaring dependencies** — in `config.json`:

```json
{
  "dependencies": ["context_menu", "undo"],
  "optionalDependencies": ["storage_area"]
}
```

`dependencies` — "load me after these, and pull them in if absent." Missing deps log a warning; cycles fall back to priority order.

`optionalDependencies` — "if these are already in the load set, load them before me." They are never auto-added. Use this when an extension *can* integrate with another but doesn't *require* it.

**`meta_base`** — the default root. Its `config.json` depends on all shipped extensions; it has no `main.js` (deps-only). When `extensions.json` says `["meta_base"]`, everything loads. For a minimal install, list only the extensions you want.

**`EXTENSION_LOAD_ORDER`** — safety net for fundamentals. Ensures `undo` (priority 10) and `context_menu` (priority 20) always load before others at the same dependency level, even without explicit dep declarations.

**User extensions** — discovered from the `user_extensions_dir` setting (default: `<data_dir>/../extensions/`, i.e. `~/.calendorio/extensions/`). Each user extension is a folder with `config.json` + `main.js`, same structure as built-in extensions. Paths in `extensions.json` (`./relative/` or `/absolute/path/`) also work.

**CLI diagnostic** — `calendorio --list-extensions` prints every extension that would load (built-in and user) in resolved order, then exits. Useful for verifying dependency resolution and user extension discovery.

**Error handling** — each extension gets a fresh API object. If `activate()` throws, the error shows as a toast; other extensions keep loading.

---

## Extension CSS

Extensions can bring their own CSS — no need to edit core CSS files.

Place a `style.css` file in your extension folder. If it exists, the loader auto-detects it and injects it as a `<link rel="stylesheet" data-extension="extensionName">` tag **before `activate()` runs**, so styles are ready when your extension builds DOM.

```
extensions/my-extension/
  config.json
  main.js
  style.css      ← auto-loaded
```

The loader waits for the stylesheet to load before calling `activate()`, with a 5-second timeout to prevent startup hangs.

If an extension needs multiple CSS files, use `@import` from within `style.css`.

### Security

- The server's path traversal protection (`safePath`) prevents `../` escapes out of the extensions directory.

### Overriding core styles

Extension CSS can target any element in the app — including core components. This is intentional. Extensions can restyle the calendar just like they can override keyboard shortcuts or contribute dialog fields.

```css
/* style.css — Tint today's column gold */
.day-column.current-day { background: rgba(255, 200, 0, 0.1); }

/* Make break events stand out more */
.event-block.break-event { outline-color: var(--color-danger); }
```

Extension stylesheets load after core CSS, so they naturally win in the cascade. User extensions load after built-in extensions, giving users the final say.

### Best practices

- **Namespace new class names** (e.g. `.my-ext-panel` not `.panel`) to avoid collisions between extensions introducing the same class. Overriding *core* classes is fine — that's the feature.
- **Use CSS variables** (`var(--color-bg)`, `var(--color-text)`, etc.) defined in `main.css` so your extension respects the app theme.

---

## The `extra_data` Convention

Store persistent event data under `event.extra_data.<ext_name>` — use `updateEventExtData` for safe merging:

```js
// Storing — safe merge, won't clobber other extensions' data
await calendar.updateEventExtData(id, 'my_ext', { urgent: true });

// Reading
const mods = event.extra_data?.my_ext ?? {};
```

(Also handles `null`/`undefined` spreading edge cases.)

---

## NavigableList

Shared keyboard-navigable list component (`components/navigable-list.js`). Manages ArrowUp/Down focus, Enter to select, Escape to cancel — used by context menu, command palette, trash panel, search panel, rules, shortcuts, and view switcher.

```js
import { createNavigableList } from '../../components/navigable-list.js';

const nav = createNavigableList({
  scope: container,             // HTMLElement — keys only handled when activeElement is inside
  focusClass: 'focused',       // CSS class on focused item (default: 'focused')
  wrap: false,                  // wrap around at list ends
  boundaryExit: false,          // at boundary, clear focus and let the event propagate
  scrollIntoView: false,        // auto-scroll focused item
  keyTarget: document,          // EventTarget for keydown
  capture: true,                // use capture phase
  onSelect(idx) { },            // Enter pressed (only if idx >= 0)
  onCancel() { },               // Escape pressed (only intercepted if provided)
  onFocusChange(idx) { },       // focus moved
});

nav.setItems(container.querySelectorAll('.item'));  // accepts NodeList or Array
nav.setFocusedIndex(0);                             // programmatic focus
nav.getFocusedIndex();                              // current index (-1 = none)
nav.clearFocus();                                    // remove focus class, set index to -1
nav.destroy();                                      // remove listener, clean up
```

**`scope`** — the container element for the list. NavigableList only handles keyboard events when `document.activeElement` is inside `scope` (or on `document.body`). When focus is on an element outside `scope` (e.g., a footer button), all keys pass through to native browser handling. This prevents NavigableList from stealing Enter/Arrow keys from buttons and other interactive elements outside the list.

**`boundaryExit`** — when `true` and the user arrows past the last (or before the first) item, NavigableList clears its visual focus and lets the event propagate. This allows browser-native focus to move to the next tabbable element (e.g., footer buttons). Use `boundaryExit: true` for lists inside modals with footer actions; use `false` (default) for standalone menus.

Does NOT handle rendering or mouse events — caller builds DOM, wires mouseenter → `setFocusedIndex(i)`.

---

## Date Format Utilities

Extensions can import shared date utilities from `util/date.js`:

```js
import { getDateFormat, formatDateByFormat, parseDateByFormat } from '../../util/date.js';

const fmt = getDateFormat();              // e.g. "DD-MM-YYYY" (reads settings internally)
const str = formatDateByFormat(date, fmt); // e.g. "19-04-2026"
const d   = parseDateByFormat(str, fmt);   // Date or null
```

`getDateFormat()` reads `date_format_order` and `date_format_sep` via `getSettings()` — no need to pass settings.
All user-facing date strings (goto-date, search matching, copy-to-date prompts) use these functions so the format is consistent.

---

## Shipped Extensions (with What They Demonstrate)

Good examples to learn from — here's what each demonstrates:

| Extension | What it shows |
|---|---|
| **navigation** | `registerAction`; `emit('navigate')`; `getInitialEvent` for now-anchored auto-select |
| **quick_edit** | `getSelectedEvent`; `updateEvent`; reading settings for configurable step size |
| **drag** | `view:rendered` hook for lifecycle; `setExclusiveKeyHandler` for Esc-to-cancel; `updateEvent`; grouped event sibling movement |
| **drag_create** | `view:rendered` lifecycle; pointer event coordination with existing handlers; `suppressNextClick` pattern; `showEventDialog` with overrides; `setExclusiveKeyHandler` for Esc |
| **context_menu** | `showContextMenu`/`closeContextMenu`; `contextMenu:opening` bus event; DOM container listener; `registerAction` for Menu key |
| **view_shortcuts** | `emit('viewChange')` to switch views; DOM scroll; zoom via CSS variable + `emit('settings:update')` |
| **view_switcher** | Fuzzy-search overlay (`Ctrl+Alt+P`); reuses palette CSS + `NavigableList`; `applyCalendarVisibilitySnapshot` for saved-view restore; `emit('viewChange')` with ndayCount; `emit('settings:update')` for saving views |
| **event_ops** | `showEventDialog`; `addEvent`/`deleteEvent`; `getVisibleEventsSorted` for post-delete selection; `openModal` import for copy-to-date dialog; `resolveTime` + `resolveCalendarDuration` + `computeBreakSegments` for break-aware adjacent-event creation; `snapToGrid` + `showToast` for adjacent-to-now creation |
| **event_navigation** | `selectNextEvent(opts)` with `preserveMulti`/`forceAdd`; `getVisibleEventsSorted` for same-day cycling |
| **event_toggles** | `updateEvent` for property toggles; capture-phase keydown inside dialogs via `eventToCombo` + `getShortcuts` |
| **ui_shortcuts** | Component imports (`showShortcutsDialog`, `showSettingsDialog`); `reloadData`; DOM class toggling; `bus.emit` for cross-component triggering (`calendar:add`) |
| **trash** | Sidebar footer widget via DOM; state subscription for reactive count; `restoreEvent`/`restoreCalendar`/`permanentlyDeleteEvent`; NavigableList |
| **undo** | Listening to all data events; `restoreEvent`; undo grouping; header widgets; state subscription; `beginUndoGroup`/`endUndoGroup` |
| **search_panel** | `registerSidebarPanel`; `registerAction` for search/scope shortcuts; `selectEvent`; `showEventDialog` |
| **command_palette** | Reading all actions (`getActions`); emitting `navigate`; settings-aware date parsing |
| **event_modifiers** | Event block decorators; `extra_data` pattern; injecting SVG into `<body>`; capture-phase dialog keydown |
| **reminders** | Event dialog field contribution (`eventDialog:buildFields` / `eventDialog:saving`); periodic scheduler; platform notifications |
| **templates** | Context menu (`contextMenu:opening`); `showEventDialog`; file storage (`readDataFile`/`writeDataFile`); undo groups |
| **location_link** | Minimal dialog extension — two fields added via `eventDialog:buildFields`/`saving` |
| **recurring_split** | Context menu with recurrence-specific payload (`recurrenceDate`, `recurrenceIndex`); undo groups |
| **refresh_watcher** | External change callbacks; `reloadData`; injecting DOM outside the sidebar |
| **clipboard** | Internal clipboard; capture-phase DOM listeners; `undo:pause`/`undo:resume`; `contextMenu:opening` for trash/slot/day; Shift-held source highlight via `keydown`/`keyup` + `view:rendered`; green inset `box-shadow` class |
| **rules** | `eventDialog:saving` with `cancelled` flag; `event:created` for non-dialog events; `readDataFile`/`writeDataFile`; `registerSettings`; dynamic `import()` for lazy UI loading; re-click save button pattern |
| **hidden_calendar_toast** | `event:created` + undo group batching; `getState('calendars')` for visibility check; `queueMicrotask` for single-event flush |
| **storage_area** | `registerRightPanel`; `createDayColumn` with swappable `eventsProvider`; `drag:drop` interception; `search:registerScope`; `extra_data.storage` flag pattern; dynamic tabs via `readDataFile`/`writeDataFile`; `showContextMenu` for tab/header right-click; copy/move to date with `promptConflict` from `util/copy-helpers.js`; copy/move to tab (whole-tab via `promptTab` dialog with inline new-tab creation, single-event via `contextMenu:opening` submenu); `contextMenu:opening` for main-view events (copy/move to storage) and day headers (copy/move day to storage); undo groups for batch operations |
| **ical** | File I/O via `FileReader`/`Blob` (no `readDataFile`); `contextMenu:opening` for day export; `eventDialog:hamburger`; drag-and-drop file import; `MutationObserver` for DOM reactivity; `fireAction` to chain actions; `beginUndoGroup`/`endUndoGroup` for batched import |
| **goals** | Per-event flag + per-occurrence completion stored under `extra_data.goals`; event block decorator with custom-styled checkbox (`pointerdown`+`click` `stopPropagation` to self-contain from drag/dialog); `eventDialog:buildFields`/`saving` for the `is_goal` field; `calendarDialog:*` for the inherited `default_is_goal`; `event:created` patching for non-dialog creates; `contextMenu:opening` with state-aware label; `registerSettings` with `select` and `checkbox` types; `search:registerScope` with `filter: (event, active) => boolean`; `event:beforeCopy` listener to strip completions on paste; CSS keyframe animations for the tick (subtle / celebratory). |

---

## Testing Extensions

The test suite validates all built-in extensions automatically:

- **Config & import validation** (`test/unit/extensions-activate.test.js`): Every extension folder is scanned. `config.json` is validated for correct schema (name, dependencies as string arrays, valid version fields). If `main.js` exists, it's dynamically imported — catching broken import graphs, missing dependencies, and syntax errors. Extensions with `main.js` must export an `activate` function. Extensions without `main.js` (like `meta_base`) must declare dependencies. All declared dependencies and optionalDependencies must exist as extension folders.
- **Loader tests** (`test/unit/extensions-loader.test.js`): The dependency resolver and topological sort are tested with stub extension folders — correct ordering, cycle detection, missing dependency handling, user extension discovery, `cssUrl` resolution, `minCalendorioVersion` enforcement, and extensions without `main.js`.
- **CSS boundary** (`test/unit/css-boundary.test.js`): Ensures core CSS files don't contain classes only used by extensions — those belong in the extension's `style.css`.
- **E2e coverage**: Most extension features are exercised by the Playwright e2e specs (search panel, undo/redo, command palette, context menus, quick edit, clipboard, templates, drag, etc.).

When writing a new extension, create a folder with `config.json` and it will automatically be picked up by validation tests. No registration needed.

---

## Design Philosophy

- **The core is slim.** The core app renders events, manages state, and provides the API surface. Most user-visible features live in extensions.
- **Extensions are isolated.** They communicate through the bus and the API — not by importing each other or reaching into core internals.
- **The bus is the contract.** The events listed in this document are stable. If an extension needs something the core doesn't emit yet, the right answer is to add a new bus event — not to reach into core modules.
- **Everything is opt-in.** Extensions that aren't loaded don't affect anything. Undo grouping works only if the undo extension is loaded. Context menu items only appear if an extension adds them.
- **Extensions can extend extensions.** The `templates` extension listens to `eventDialog:hamburger`, which the `undo` extension doesn't know about — they're decoupled. Any extension can define and emit its own events for other extensions to consume.
