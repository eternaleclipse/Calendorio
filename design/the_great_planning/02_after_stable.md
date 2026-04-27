# Phase 2 — After Stable

**Read `base.md` first.** These features are implemented after v0.2.0 is released. They can be done in any order — pick whatever fits the session.

---

## 2.1 Copy Event Details (Clipboard)

### Summary

Internal clipboard for events. Copy an event's details, paste it somewhere else. Not the system clipboard — an in-app clipboard that preserves all event properties.

### Type: Extension

### Design

- **Copy**: Ctrl+C when event is selected, or "Copy event details" in right-click menu, or "Copy event details" in the 3-dot hamburger menu of the edit dialog
- **Paste**: Ctrl+V pastes to the currently selected day (at current time), or right-click empty slot → "Paste event details here" (pastes at clicked time)
- The clipboard stores a full event snapshot (minus the ID — paste creates a new event)
- Start time is overridden on paste (to wherever you're pasting). All other fields preserved.
- Setting: `clipboard_in_undo_stack` (boolean, default OFF) — whether copy/paste operations appear in the undo stack

- Also add "copy" to the right-click-menu of the search-results of trashed events.

- Also add "ctrl+shift+c" and "ctrl+shift+v" assigned as "copy/paste event calendar", thus making it easy to assign calendars to other events.
- Also have "shift+left-click" as "copy event calendar", and "shift+left-click" as paste it.

### Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `event.copy` | Copy event details | `Ctrl+c` | Event Actions |
| `event.paste` | Paste event here | `Ctrl+v` | Event Actions |
same for "event.copy_calendar" and "paste_calendar"

### Starting Points

- How `event_ops.js` handles duplicate (similar flow but without clipboard)
- The context menu extension (for adding "Copy" and "Paste" items)
- The hamburger menu bus event (`eventDialog:hamburger`)
- How the undo extension tracks operations

### Verification

- Select event → Ctrl+C → navigate to another day → Ctrl+V → new event appears with same details
- Right-click empty slot → "Paste event details here" → event at clicked time
- Ctrl+Z undoes the paste (if undo tracking is on)
- same for ctrl+shift+c/v

---

## 2.2 Placeholder Functions

### Summary

Extend the placeholder system to support function calls in titles of recurring events. Example: `"meeting with {{day_name_short((%d + 3) % 7)}}"`. Security-focused: no eval, no arbitrary code — only allowlisted functions.

### Type: Core utility

### Design

- **Parser**: Recursive descent (or simple expression parser). Handles nested parentheses, arithmetic operators, and function calls.
- **Supported functions** (allowlist only):
  - `day_name(n)` — full weekday name for day index n (0=Mon or 0=Sun per setting)
  - `day_name_short(n)` — short weekday name
  - `month_name(n)` — full month name for month index n (0=Jan)
  - `month_name_short(n)` — short month name
- **Smart modulus** (applied automatically when result would be out of range):
  - Weekdays: mod 7
  - Months: mod 12
  - 2-digit year: mod 100
  - Day-of-month: no modulo (would produce invalid dates)
- **Multi-operation expressions**: `{{%d * 3 + 2}}`, `{{(%d + 3) % 7}}`
- **Security**: No `eval()`, no `new Function()`. The parser only recognizes: integers, `%d`, `+`, `-`, `*`, `/`, `%`, parentheses, and allowlisted function names. Anything else → literal string (no error, just not expanded).

### Starting Points

- The existing placeholders utility (how `%d` and `{{...}}` are currently parsed and expanded)
- The recurrence expansion path (where placeholders are resolved in the rendering pipeline)
- The existing test file for placeholders

### Verification

- Title `"Lesson {{%d * 2}}"` with daily repeat → "Lesson 2", "Lesson 4", "Lesson 6"
- Title `"{{day_name_short((%d + 1) % 7)}}"` → cycles through short day names
- Invalid expression `"{{eval('alert(1)')}}"` → renders literally, no execution
- Existing simple placeholders still work (`%d`, `{{week_number}}`, etc.)

---

## 2.3 Custom Views

### Summary

Complete the saved-views system. A custom view combines view type + calendar visibility. Users can save, name, and switch between views via a fuzzy-search menu (Ctrl+Alt+P).

### Type: Core + Extension

### Design

- **Saved view data** (stored in `views.json`):
  ```
  { name, viewType, ndayCount?, visibleCalendars: [ids], hiddenCalendars: [ids] }
  ```
- **Ctrl+Alt+P menu**: Opens a fuzzy-searchable list of:
  - Default views (Day, 3-Day, Week, Month)
  - Saved custom views
  - "Save current as custom view" option (at bottom)
- **Save**: Captures current view type, nday count, and which calendars are visible/hidden
- **Switch**: Applies view type and calendar visibility in one action

### Month View Convergence

Separate sub-goal: reduce the divergence between month view and time-grid views.

- Create a shared "event indicator" component that both month cells and time-grid day-columns use
- This means month view event click handling, selection highlighting, and context menus share code with time-grid views
- Not a full rewrite — just extract the shared rendering/interaction into a component

### Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `view.switcher` | Open view switcher | `Ctrl+Alt+p` | Views |
| `view.save-current` | Save current as custom view | (none) | Views |

### Starting Points

- The view manager (how views are registered and switched)
- The existing `saved-views.js` component (may already have partial implementation)
- Month view implementation (how it differs from time-grid views)
- How calendar visibility toggling works in the calendar panel

### Verification

- Set up week view with 2 calendars hidden → Ctrl+Alt+P → "Save current" → name it
- Switch to day view → Ctrl+Alt+P → select saved view → switches to week view with correct calendars
- Fuzzy search works in the view switcher
- Month view: clicking/selecting events works the same as in time-grid views

---

## 2.4 Storage Area

### Summary

A persistent "parking lot" for events — a day-column on the right side of the app that's not bound to any date. Users can stash events there during planning and move them to real days when ready.

### Type: Base extension (uses core `registerRightPanel` API)

### Design

- **Core addition**: `calendar.registerRightPanel(element, opts)` API method — symmetric with `registerSidebarPanel` but for the right side of the app. Handles toggle show/hide and responsive layout.
- **Storage extension**: Renders a day-column in the right panel. Events in storage are stored in `storage_events.json` (separate from regular events).
- **Persistence**: Global across all views and dates.
- **Interaction**: Drag events to/from storage. Keyboard shortcuts for move-to/from.
- **Undo**: Every move to/from storage is undoable.

### Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `storage.move-to` | Move selected event to storage | (none) | Storage |
| `storage.move-from` | Move selected event from storage | (none) | Storage |
| `storage.focus` | Move focus to storage panel | (none) | Storage |
| `storage.focus-back` | Move focus back to main view | (none) | Storage |
| `storage.clear` | Clear all storage events | (none) | Storage |
| `storage.toggle` | Toggle storage panel visibility | (none) | Storage |

plus, maybe, add 3 shortcuts:

- `s`: toggle open/close storage (i.e. show/hide it)
- `shift+s`: toggle focus on storage or on main view
- `ctrl+shift+s`: if acts on event from main view -> move to storage. If acts of event from storage -> move to main view

### Starting Points

- `registerSidebarPanel` implementation (to understand the pattern for `registerRightPanel`)
- Day-column component (the storage area renders like a day column)
- How events are stored and loaded (for the separate storage_events.json)
- The undo extension (how to integrate storage operations)

### Verification

- Toggle storage panel visible/hidden
- Drag event from calendar to storage → event disappears from day, appears in storage
- Keyboard: select event → storage.move-to → event moves to storage
- Focus to storage → navigate events there → storage.move-from → event appears in current day
- Ctrl+Z undoes the move (event returns to its original location)
- Storage persists across app restarts

---

## 2.5 Event Edit Field Reorder

### Summary

The event edit dialog has accumulated fields over time. Reorder them so the most commonly used fields are at the top.

### Type: Core

### Design

Proposed order (most common → least common):

1. Title
2. Start time / End time / Duration (the active pair based on defined-by)
3. Defined-by selector
4. Description
5. Calendar assignment
6. Color
7. Recurrence
8. Toggle fields (all-day, break, uncertain, background) — with grayed-out shortcut hints
9. Location, Web link
10. Timezone (shown/hidden per setting)

The toggle fields at position 6 get small grayed-out text showing their keyboard shortcut (e.g., "Alt+B" next to break toggle). This serves as both documentation and justification for placing them lower in the form.

### Consideration

Should the field order be user-configurable? A `event_dialog_field_order` setting would be powerful but complex (extensions inject fields too). Evaluate the complexity vs. benefit during implementation — it might not be worth it for v0.2.

### Starting Points

- The event dialog component (how fields are currently built and ordered)
- How extensions inject fields (they use DOM insertion relative to existing elements — reordering might break their `insertAdjacentElement` targets)
- The keyboard shortcuts system (for displaying shortcut hints)

### Verification

- Open event dialog → fields appear in new order
- All fields still save correctly
- Extension-injected fields (location, web link, reminders) still appear in reasonable positions
- Shortcut hints show correct current bindings (not hardcoded strings)

---

## 2.6 Browser Support

### Summary

Allow the app to run in a regular browser (Firefox/Chrome) without Electron, via a minimal local HTTP server that handles file I/O.

### Type: New backend

### Design

- **Server**: Minimal HTTP server (Node.js, no framework) that serves:
  - Static files (frontend/)
  - REST endpoints for file operations (read/write/list)
  - WebSocket for file change notifications (optional)
- **Frontend detection**: `if (window.storageBackend)` → Electron mode. Else → HTTP mode.
- **HTTP storage backend**: Implements the same interface as the Electron preload, but via fetch() calls to localhost.
- **Reduced functionality in browser mode**:
  - No native notifications (use browser Notification API instead, if permitted)
  - No file watching (poll via periodic fetch, or WebSocket)
  - No atomic writes guarantee (server does its best)

### Risks

- Scoped storage paths: the server must not expose arbitrary file access (security)
- CORS: server must set appropriate headers for localhost
- If the complexity is too high for too little gain, this feature may be deferred

### Starting Points

- `preload.js` (the full interface that the server must replicate)
- How `window.storageBackend` is used throughout the frontend
- Existing `main.js` electron entry point

### Verification

- `node server.js` → opens in browser → app loads
- Create/edit/delete event → persists across page reload
- Settings changes persist
- Compare behavior: same actions in Electron vs. browser produce same results

---

## 2.7 Testing

### Summary

Introduce end-to-end tests using Playwright (which supports Electron natively). Start with core CRUD scenarios.

### Type: Infrastructure

### Design

- **Framework**: Playwright (has first-class Electron support via `electron.launch()`)
- **Test scenarios** (start small, grow over time):
  1. App boots without errors
  2. Create event → appears in view
  3. Edit event → changes persist
  4. Delete event → goes to trash
  5. Undo → event restored
  6. Switch all 4 views → no crash
  7. Open/close all dialogs (settings, shortcuts, trash)
- **CI**: Run tests on every commit (GitHub Actions or similar)
- **Data isolation**: Tests use a temporary data directory (not the user's real data)

### Starting Points

- Existing test setup (`vitest.config.js`, test/ directory)
- Playwright docs for Electron testing
- How the app initializes (app.js → loadAllExtensions → render)

### Verification

- `npm test` runs unit tests (existing vitest)
- `npm run test:e2e` runs Playwright tests against Electron
- Tests pass in CI

---

## 2.8 Cycle Event Navigation

### Summary

Two small settings that control what happens when Tab/Shift+Tab or ↓/↑ reach the boundary of events in the current view.

### Type: Core (settings + logic in event_navigation extension)

### Design

- **Setting 1**: `tab_cycle_in_day` (boolean, default ON — current behavior)
  - ON: Tab on last event wraps to first event in same day
  - OFF: Tab on last event stops (no wrap)

- **Setting 2**: `event_nav_boundary_mode` — what happens when ↓/↑ reaches the last/first event in the view
  - `"jump"` (default, current behavior): auto-navigates to next view period and selects first/last event there
  - `"stop"`: stops at the boundary, does nothing
  - `"wrap"`: wraps to first/last event in current view

### Starting Points

- Event navigation extension (where next/prev event logic lives)
- How `event_nav_cross_view` setting currently controls cross-view jumping
- The selection module's `selectNextEvent`/`selectPrevEvent` logic

### Verification

- tab_cycle_in_day OFF: Tab on last event in day → nothing happens
- tab_cycle_in_day ON: Tab on last event → wraps to first
- boundary_mode "stop": ↓ on last event in week view → nothing
- boundary_mode "wrap": ↓ on last event → selects first event in same view
- boundary_mode "jump": ↓ on last event → navigates to next period (current behavior)
