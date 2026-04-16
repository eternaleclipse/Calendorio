# Calendorio -- Implementation Plan (Plan I)

See also: `guidelines_C.md` (current design principles), `plan_H.md` (previous state).

## What was done (Plans B → H)

See `plan_H.md` for the full list. In short: Phase 1 complete, partial Phase 2, major refactor in Plan G/H splitting app.js into core/actions modules, event bus, extension API skeleton.

## What changed in Plan I (this session)

Based on `guidelines_C.md`, which introduced:
1. A "major extensions rework" — extensions must be actual files with hooks
2. Several new features: undo/redo, command palette, occurrence placeholders, improved search

### Extensions Rework

The extension API now has real hooks and real built-in extensions.

**New hooks emitted by core:**

| Bus event | Payload | Emitted from |
|-----------|---------|--------------|
| `event:created` | `{ event }` | `storage.addEvent` |
| `event:willUpdate` | `{ id, before }` | `storage.updateEvent` before write |
| `event:updated` | `{ event, before }` | `storage.updateEvent` after write |
| `event:willDelete` | `{ event }` | `storage.deleteEvent` before write |
| `event:deleted` | `{ eventId, event }` | `storage.deleteEvent` after write |
| `event:restored` | `{ event }` | `storage.restoreEvent` after write |
| `popup:created` | `{ element, title }` | `modal.openModal` |
| `popup:closed` | `{ element, title }` | modal close |

**Expanded `createExtensionAPI()`:**
- `getActions()` → all registered keyboard actions by category (NEW)
- `showToast(msg, opts)` → toast notifications (NEW)
- `addHeaderWidget({ element })` → inject element into header bar widget group (NEW)

**New extension loading in `app.js`:**
```js
loadExtension(undoExt);
loadExtension(commandPaletteExt);
// ... mount header bar ...
setHeaderBarForExtensions(headerBar); // delivers queued widgets
```

**New built-in extensions (frontend/js/extensions/):**
- `undo.js` — undo/redo (see below)
- `command-palette.js` — command palette (see below)

### New Feature: Undo / Redo

File: `frontend/js/extensions/undo.js`

- **Ctrl+Z** — hard undo (data changes: create/update/delete/restore events)
- **Ctrl+Y / Ctrl+Shift+Z** — redo
- **Ctrl+U** — soft undo (data changes + view navigation + event selection)
- Hooks into `event:created`, `event:willUpdate`, `event:updated`, `event:willDelete`, `event:deleted`, `event:restored`
- Stack: `{ description, timestamp, undo: async fn, redo: async fn }`, max 100 entries
- Toast on undo/redo: `Undid "Create Meeting" (3 undos left)`
- Age prompt: if action older than `settings.undo_age_prompt_minutes` (default 2), shows `window.confirm`
- `skipRecording` flag prevents recursive stack entries during undo/redo
- Header buttons (↩ ↪) injected via `calendar.addHeaderWidget`

Soft undo also subscribes to `state.currentDate`, `state.currentView`, `state.selectedEventId` and emits:
- `softUndo:navigate` → handled in app.js to update state + re-render
- `softUndo:select` → handled in app.js to call `selectEvent(id)`

### New Feature: Command Palette

File: `frontend/js/extensions/command-palette.js`

- **Ctrl+Shift+P** — open palette (all actions, fuzzy-searchable)
- **Ctrl+G** — open palette pre-set to goto-date mode (same as typing `:` prefix)
- Reads all actions via `calendar.getActions()`, fuzzy-filters + sorts
- Keyboard navigation: ↑↓ arrows + Enter
- `:YYYY-MM-DD`, `:YYYY/MM/DD`, `:YYYY.MM.DD`, `:YYYYMMDD` goto-date formats
- `:YYYY-Www-DayName` (ISO week + weekday) goto-date format
- On date selection: emits `palette:navigate` → app.js updates `state.currentDate` + re-renders

### New Feature: Occurrence Number Placeholders

Files: `frontend/js/util/placeholders.js`, updated `frontend/js/util/recurrence.js`

Supported placeholders in recurring event titles:
```
%d              → 1-based occurrence index (adjusted by recurrence.starting_index)
{{%d + 2}}      → safe arithmetic on %d (digits, +-*/% () only)
{{week_number}} → ISO week number of the occurrence date
{{yyyy}}        → full 4-digit year
{{yy}}          → 2-digit year
{{mm}}          → zero-padded month (01–12)
{{m}}           → month number (1–12)
{{dd}}          → zero-padded day of month
{{d}}           → day of month
{{day_name}}    → full weekday name (e.g. "Tuesday")
{{day_short_name}} → short weekday name (e.g. "Tue")
```

Data schema: `event.recurrence.starting_index` (number, default 1) — adjusts the index base for forked recurrences (e.g. "apply from occurrence 5 onward" sets `starting_index = 5`).

Recurrence instances now carry `_recurrenceOccurrenceIndex` (1-based count).

### Improved: Search Panel

File: `frontend/js/components/search-panel.js` (rewritten)

- **Fuzzy search** (ON by default, `~` toggle)
- **Regex search** (`.*` toggle, mutually exclusive with fuzzy)
- **Scope checkboxes**: Title (ON), Desc (OFF), Date (OFF), Calendar (OFF)
- **Sort by proximity to now**: future soonest-first, past most-recent-first (closest to now at boundary)
- **Keyboard nav**: ↑↓ arrows + Enter to jump to event
- Max 30 results (was 20)
- **Ctrl+P** registered as `ui.goto-event` (focuses search in sidebar)

### New Utilities

| File | Purpose |
|------|---------|
| `util/toast.js` | `showToast(msg, { duration, type })` — auto-dismiss toasts |
| `util/fuzzy.js` | `fuzzyMatch`, `fuzzyScore`, `fuzzyFilter`, `highlightFuzzy` |
| `util/placeholders.js` | `expandPlaceholders(title, idx, startingIdx, date)` |

## What was fixed / added in session 8 (bug + feature sprint)

### Bug fixes
1. Uncertain all-day event invisible → CSS: `.event-block.all-day.uncertain::before { display:none }` + direct background
2. Background event wrong color → CSS: white surface fill + colored border, opacity 0.75
3. Enter key in create-event dialog → `modal.addEventListener('keydown', ...)` → `.btn-primary.click()`
4. Undo doesn't refresh visual → `calendar.emit('data:reload')` in undo/redo; `bus.on('data:reload', reloadAndRefresh)` in app.js
5. Shift+Up/Down on all-day → guard in `quickEditSelected`: skip time-based ops when `event.all_day`
6. Escape doesn't close modals (settings/trash) → `keyboard.js`: return early when `#modal-overlay` is visible
7. Trash view no search → added `input.searchable-list-input` with Ctrl+F + live filter in `trash-panel.js`
8. Tab in time-picker goes wrong → removed Tab key handling from `time-picker.js` (ArrowLeft/Right only)
9. Wobbly uncertain all-day invisible → see fix #1
10. Search sidebar buttons clipped → reduced `search-input-row` padding (16px→8px), `min-width:0` on input
11. Free-scroll jump forward → `container._freeScrollTarget = 0` set before forward navigation

### New features
1. Search scope chord: **Ctrl+K then T/S/D/C** → toggles Title/Desc/Date/Cal scope; registered in `ui-actions.js` using `keyboard.startCapture`
2. Trash scope in search: 6th checkbox "Trash"; shows deleted events with strike-through + "(deleted)" label
3. Hover text on scope labels: `title` attribute on each scope `<label>`
4. Scope labels updated: `[T]itle`, `De[s]c`, `[D]ate`, `[C]al`, `Trash`
5. Break event display setting: `break_display: 'title'|'time'` — controls whether event title shows on break segments
6. Save last view: `save_last_view` setting — saves `last_view`/`last_date` to settings on every navigation, restores on startup

### data:reload bus event
Extensions can emit `'data:reload'` to trigger a full `reloadAndRefresh()` in `app.js`.

## What's still pending (from guidelines_C.md)

- [ ] **Searchable GUIs** (5.2): Ctrl+F focuses search in any open modal/popup (via `popup:created` hook)
- [ ] **RTL support** (19): per-element RTL based on first character — eventBlock:rendered hook + extension
- [ ] **Free-scrolling visual indicator** (21): hours-from-different-day indicator in time gutter
- [ ] **Undo stack persistence** (6): persist to `undo_stack.json` across restarts
- [ ] **Gmail integration** (28): read-write Google Calendar as another calendar backend
- [ ] **Group events** (16): PowerPoint-style linked event groups
- [ ] **eventBlock:rendered** bus event for per-event extension hooks

## Project Structure (updated)

```
frontend/js/
  app.js                   (loads extensions, handles softUndo:* and palette:navigate)
  storage.js               (emits event:* bus events)
  state.js                 keyboard.js

  core/
    extensions.js          (expanded API: getActions, showToast, addHeaderWidget)
    view-manager.js        context-menu-handler.js   selection.js

  actions/
    navigation.js   event-actions.js   quick-edit.js   ui-actions.js (Ctrl+P added)

  extensions/              (NEW directory)
    undo.js                (undo/redo extension)
    command-palette.js     (command palette extension)
    templates.js           (event/day/week copy & template save — NEW)

  components/
    modal.js               (emits popup:created/closed)
    header-bar.js          (addWidget() API for extensions)
    search-panel.js        (rewritten: fuzzy, scope, keyboard nav)
    ... (rest unchanged)

  util/
    toast.js               (NEW)
    fuzzy.js               (NEW)
    placeholders.js        (NEW)
    recurrence.js          (tracks occurrence index, applies placeholders)
    ... (rest unchanged)
```

## Verification Additions

1. **Undo/Redo**: Create event → Ctrl+Z → event removed. Edit event → Ctrl+Z → original restored.
2. **Undo toast**: Toast appears with description + count after each undo/redo.
3. **Undo age prompt**: Manually modify an event, wait 2+ min, Ctrl+Z → confirmation dialog.
4. **Undo buttons**: ↩/↪ in header bar, disabled when stack empty.
5. **Command palette**: Ctrl+Shift+P opens fuzzy-searchable action list. Enter executes.
6. **Goto date**: Ctrl+G → type `:2026-04-20` → Enter → view jumps to that date.
7. **Occurrence index**: Create recurring event with title `Lesson %d` → instances show `Lesson 1`, `Lesson 2`, etc.
8. **{{expressions}}**: Title `Week {{%d + 0}} - {{day_name}}` → `Week 1 - Monday`, etc.
9. **Fuzzy search**: Type `mtng` → finds events titled `Meeting`.
10. **Search scope**: Enable "Desc" checkbox → matches event descriptions too.
11. **Search keyboard nav**: ↑↓ arrows navigate results, Enter jumps to event.
12. **Ctrl+P**: Focuses search sidebar.
