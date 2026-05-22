# Calendorio — Features & Keyboard Shortcuts

A power-user's local calendar app with full keyboard control and extensible architecture.

---

## 🗑️ Trash & Recovery

- Deleted events/calendars move to `deleted/` (recoverable)
- You can **Open the trash** to: View, search, and restore deleted events
- Deleting from the trash **permanently deletes** the events

---

## 📱 Mobile & Responsive

anything about mobile is **!not implemented yet!**

### Landscape Mode
- Full support for screen rotation

### Responsive Design
- Sidebar collapses to hamburger on narrow screens (≤768px)
- Calendar creation (`calendar.create` action, no default shortcut) opens an inline input in the sidebar; auto-opens the sidebar if collapsed. Triggered via `calendar:add` bus event.
- Touch-friendly event creation and editing
- Mobile gestures for event operations (click-and-hold for multi-select)

### Platform-Specific
- Desktop notifications (Linux: `notify-send`, Windows: native)
- Android: Cordova-based APK (`calendorio/cordova/`); WebView wraps the same frontend
- Android data directory: `Android/data/com.calendorio.app/files/data/` (file-based JSON, browsable on device)
- Android touch gestures: long-press for context menu, swipe to navigate, pull-down for command palette
- Android bottom navigation bar + configurable scrollable action toolbar
- File sync: polling (default 30s) + refresh on app resume — Syncthing-friendly

---

## ⚙️ Settings & Customization

### Application Settings
**Shortcut:** `Ctrl+,`

Configure how the app looks and behaves:
- **Time & Date**:
  - Week start day (default Monday)
  - Time format: 12h / 24h (default 24h)
  - Date order: YYYY/MM/DD, DD/MM/YYYY, MM/DD/YYYY (default YYYY/MM/DD)
  - Date separator: / - . (default /)
  - Day name format: full / short / narrow (default short, e.g. "Mon")
  - Day start hour: 0–23 (default 7)
- **Views**:
  - Default view: day / nday / week / month (default week)
  - N-day view columns: 1–14 (default 5 on wide screens, 3 on narrow)
  - N-day arrow key behavior: scroll / fixed (default scroll)
  - View anchor shift: `Alt+Shift+←/→` shifts view by 1 day (N-day fixed mode: shifts block alignment; week: shifts week start). Session-only, resets on restart.
  - (boolean): Restore last view on startup (default ON)
  - (boolean): Restore last selected day on startup (default OFF)
  - Saved views: stored in `settings.saved_views[]`, each with view type, N-day count, and visible/hidden calendar IDs
  - (boolean): Free-scroll mode (default OFF)
  - (boolean): RTL day order (default OFF)
  - Scroll step for Ctrl+J/K in px (default 200)
- **Events**:
  - Quick-edit step size in minutes (default 15)
  - Ctrl+Shift+Arrow move distance: always one week / one view period (default: week)
  - Event creation snap grid in minutes (default 15) — also used for drag-to-create preview alignment
  - Create-to-now snap grid in minutes (default 5) — separate snap for Ctrl+P and create-before-from-now
  - Default defined-by for new events: start+duration / start+end / end+duration (default start+duration)
  - (boolean): Confirm before delete (default OFF)
  - (select): After deleting an event, select: next / previous (default) / first in day / first in view / none
  - (boolean): Confirm before deleting custom views (default ON)
  - (select): At view boundary: jump to next/previous period (default) / stop / wrap to first or last event in view
  - When no event is selected and today is in view, ↓/↑ anchor from the current time (first event after/before "now")
  - (boolean): Auto-select event on day/week navigation (default ON). Day navigation selects nearest by start time; view-level uses first/now-anchor.
  - (boolean): Tab wraps around events in the same day (default ON)
  - (boolean): Show timezone selector in event dialog (default OFF)
  - (boolean): Menu wrap navigation — arrow keys cycle top/bottom in menus (default OFF)
- **Multi-day events**:
  - (boolean): Show day index suffix in all-day section (default OFF)
  - (boolean): Show day index suffix in regular section (default OFF)
- **Duplicates**:
  - (boolean): Add suffix on duplicate (default ON)
  - Duplicate suffix text (default "(copy)")
- **Clipboard**:
  - (boolean): Track clipboard paste in undo stack (default OFF)
- **Breaks**:
  - Break event display: title on all segments / time only (default title)
- **Undo**:
  - Undo age prompt threshold in minutes (default 5)
  - Max undo stack size (default 10,000)
  - (boolean): Persist undo stack across restarts (default OFF) **!not implemented yet!**
- **Display**:
  - Description indicator on event blocks: none / dot (•) / lines (≡) / corner fold (default: fold). Shows in the top corner opposite the title when an event has a non-empty description. Respects text direction (RTL titles flip the indicator to the left).
  - Hour height / zoom in px (default 72) — adjustable via `+`/`-` (numpad), `Ctrl+Scroll`, or Settings
  - Toast notification duration in ms (default 3,000)
  - When events are created on hidden calendars (dialog, copy, paste, import, rules), a toast shows the count
  - Search max results shown (default 50)
  - Search date range default in ± days (default 7)
  - Search date range: recurring events — each occurrence / base event only (default: each)
  - (boolean): Include hidden calendars in search (default ON)
  - Event block minimum height in px (default 18). At low zoom, event blocks adapt through three stages: compact padding (< 32px), time hidden (< 28px, tooltip shown on keyboard selection), micro font (< 16px). Break events use a lower minimum height (4px) to avoid overlapping segments.
  - Validation error dismiss timeout in ms (default 4,000)
- **Calendar**:
  - (boolean): Case-sensitive alphabetical sort (default OFF) — controls whether the "Abc" sort button treats upper/lowercase as distinct
- **Advanced**:
  - Free-scroll total hours (default 30)
  - Recurrence max expanded instances (default 500)
  - Drag movement threshold in px (default 4)
  - Time picker digit entry timeout in ms (default 800)
  - Time picker year range min / max (default 2000 / 2099)
  - User extensions directory (default empty — path to load additional extensions from)
- **Logging**: (see Logging section below)
  - Log level: off / minimal / normal / verbose / debug (default normal)
  - Log directory (default logs/)
- **Extensions**:
  - Extensions that register settings show their controls here (collapsible sections)
  - Extensions without registered settings show name + status

The Settings dialog is organized into tabs (General, Logging, Extensions). Each tab has collapsible sections with chevron headers. Searchable: Ctrl+F or just start typing to filter settings by label — non-matching fields are hidden, matching sections auto-expand, and the dialog switches to the tab with matches. Keyboard: Arrow Left/Right switches tabs, Arrow Down/Up and Page Up/Down jump between section headers (arrows only when focused on a header; Page keys are context-aware from anywhere), Enter/Space toggles collapse on a focused header.

### Themes & Colors

- Dark theme by default (customizable) **!not implemented yet!**
- All colors via CSS custom properties **!not implemented yet!**
- Per-event color picker with presets (recently used, common colors)
- Each event defaults to inherit the color from the calendar it is assigned to.
- And calendars inherit from each other (e.g. "Local/Health/Sport" inherits its color from "Local/Health", which inherits from "Local").
  - That is, they inherit the color only if no color was chosen manually.
- **Font color**: Separate from background color. Calendars have a "Default font color" (defaults to "Auto" — calculated from background for contrast). Events inherit font color from their calendar, or override it per-event via the "Font color" section in the event dialog (checkbox "Inherit from calendar", checked by default).

---

## 🚀 Power-User Features

### Automation Rules

Rules are stored in `rules.json` via the extension data file API. Each rule has:
- **Conditions**: flat list with per-pair AND/OR connectors. Evaluation uses Disjunctive Normal Form (AND binds tighter than OR).
- **Actions**: list of `{ field, value }` pairs to apply when conditions match.
- **Trigger**: `"dialog_only"` (fires in `eventDialog:saving` with `_touched` context) or `"all_new"` (also fires in `event:created` for paste/template events).
- **Per-action `only_if_untouched`**: actions can be guarded by checking `_touched` — if the user manually changed the target field (calendar, color, duration), the action is skipped. Uses `TOUCHED_KEY_MAP` to map action fields to `_touched` keys.
- **Confirmation flow**: uses the `cancelled` flag on `eventDialog:saving` payload to pause the save, show a prompt overlay, then re-click the save button on approval.

The extension is split into three files:
- `extensions/rules.js` — hooks and storage
- `extensions/rules_ui.js` — dialogs and condition builder UI
- `util/rules-engine.js` — pure evaluation functions (no state/DOM dependencies)

Core change: `event-dialog.js` now adds `calendar_id` to `formData._touched` on calendar change, and supports a `cancelled` flag on the `eventDialog:saving` payload to abort saves.

Extension setting: `confirm_by_default` (default false) — whether new rules default to requiring confirmation.

### Clipboard Source Highlight

When the calendar clipboard has a source event (from Shift+right-click or `Ctrl+Shift+C`), holding Shift shows a green inset ring on the source event block. Uses `box-shadow: inset 0 0 0 2px` to avoid conflicting with the selection `outline`. Compound CSS rules combine the green ring with selection's blue glow when both apply. Shift+right-click on empty space clears the calendar clipboard. Edge cases: source not in view → no highlight (graceful); view re-render while Shift held → re-applied via `view:rendered`; window blur → treated as Shift release.

### Logging

Calendorio writes structured logs to daily files (`calendorio-YYYY-MM-DD.log`) in a configurable directory.

**Log levels** (configurable in Settings > Logging):

| Level | What gets logged |
|-------|-----------------|
| Off | Nothing |
| Minimal | App startup, loaded extensions (with total timing), shutdown |
| Normal (default) | + Event create/edit/delete, navigation, undo/redo |
| Verbose | + Selection changes, view render timing, modal open/close, settings changes, per-extension load timing |
| Debug | + Keyboard dispatch chain (combo, zone, matched/filtered actions, selection context), zone transitions, interceptor stack, modal key dispatch, state changes, view refresh timing, all bus events with full data |

Errors and crashes are always logged regardless of level (unless Off).

**Configuration:**
- **Log level**: Settings > Logging > Log level
- **Log directory**: Settings > Logging > Log directory (relative to data dir, or absolute path; default: `logs/`)
- **Debug mode**: Start with `CALENDORIO_DEBUG=1` to override log level to debug for the session (does not change saved settings)
- Level changes take effect immediately; directory changes apply on next restart

**For extension authors:**
- Use `calendar.createLogger('my-ext')` to get a scoped logger
- Returns `{ info, warn, verbose, error, debug }` — each writes to the log file and console

---

---

## 🔍 Search Design Decisions

**Hidden ≠ deleted.** Hidden-calendar events are fully functional — just not rendered in the grid. They can be navigated to, edited, and right-clicked from search results. Deleted events are in trash: read-only, no navigation, no context menu.

**Recurring events in date range search.** Two modes (setting: `search_date_range_recurrence`):
- `"each"` (default): expands recurring events into individual occurrences within the range. Uses `getExpandedEvents()` — a general form of `getVisibleEvents()` without the calendar-visibility filter. Each occurrence appears as a separate result with its own date and expanded title (e.g., "Lesson 5").
- `"base"`: checks only the parent event's start date. Faster but misses occurrences that fall in the range when the parent started outside it.
- Trash/deleted events always use base mode (trash is for recovery, not browsing).

**`getExpandedEvents(rangeStart, rangeEnd, { includeHidden, includeStorage })`** is the generalized expansion function in `state.js`. `getVisibleEvents` is now a thin wrapper: `getExpandedEvents(start, end, { includeHidden: false })`.

**Dynamic scope filters.** The search panel's `search:registerScope` accepts an optional `filter: (event, active) => boolean`. The filter runs for every candidate event with the scope's current checked state. This is how the Storage, Goal, Completed, and Uncompleted scopes are wired — each lives in its owning extension and the search panel applies them uniformly, with no scope-specific code in the panel itself. Use `!active || predicate` for "filter when ON" (e.g. Goal) or `active || predicate` for "filter when OFF" (e.g. Storage).

---

## 📦 Storage Area

A persistent "parking lot" for events — a day-column in the right panel, not bound to any date. Events keep their real date+time; only the rendering normalizes them to a reference date.

**Data model.** Storage events live in the regular events array with `extra_data: { storage: true, storage_day: <tabId> }`. This lets all existing interactions (selection, quick edit, drag, resize, undo) work with zero modifications.

**Storage tabs.** Multiple named tabs, each identified by a numeric `storage_day` value. Tab metadata stored in `storage_tabs.json` (via `calendar.writeDataFile()`):
```json
{ "tabs": [{ "id": 0, "name": "Storage" }, { "id": 1, "name": "Study Day" }] }
```
Default: one tab `{ id: 0, name: "Storage" }`. Dynamic add/rename/delete via UI or keyboard actions. Active tab persisted as extension setting (`active_tab_id`).

**Tab switching.** Uses a swappable `eventsProvider`: `makeStorageEventsProvider(tabId, referenceDate)` filters events by `storage_day`. On switch, the provider is replaced and `storageCol.update()` re-renders. The day-column's `dataset.storageDay` is updated so context menu slot detection remains correct.

**Copy/Move to date.** Right-click the tab bar to copy or move all events in a tab to a calendar date. Uses `promptConflict()` for title-based conflict resolution (same pattern as day/week copy in `templates.js`). Shared helpers live in `util/copy-helpers.js`.

**Right panel API.** Core provides `calendar.registerRightPanel(element)` plus `showRightPanel()` / `hideRightPanel()` / `toggleRightPanel()` / `isRightPanelOpen()` — symmetric with the left sidebar but with show/hide control.

**Drag integration.** `drag.js` collects `.day-column` elements from both `#calendar-container` and `#right-panel`, emitting a `drag:drop` bus event before applying changes. The storage extension intercepts cross-panel drops.

**Keyboard: Ctrl+Left/Right for tabs.** Storage tab navigation (`storage.prev-tab`/`storage.next-tab`) and storage event navigation (`storage.next-event`/`storage.prev-event`) use the interaction zone system — they're scoped to `storageArea` and use `mirrorOf` to inherit shortcuts from their mainView counterparts. When `activeZone` is `storageArea`, the storage actions fire instead of calendar navigation. Additionally, `storage.cycle-next-tab` / `storage.cycle-prev-tab` (`Ctrl+Tab` / `Ctrl+Shift+Tab`) are global-zone actions that cycle through tabs with wrapping, without shifting focus — `switchTab(id, { select: false })` skips the `selectEvent` call.

---

## 🎯 Goals

Mark any event as a "goal" and tick it complete from a checkbox rendered on the event block — for the satisfaction of crossing tasks off the list.

**Data model.** Per-event under `event.extra_data.goals`:
- `is_goal: boolean` — when true, the goal checkbox is rendered on the event block.
- `completions: { [YYYY-MM-DD]: ISO timestamp }` — keyed by `toDateISO(event.start)` for non-recurring events and by `_recurrenceDate` for recurring instances. Truthy timestamp = complete; absent = incomplete.

The unified per-date key means recurring and non-recurring events share one shape. For a recurring event, ticking Wednesday only completes the Wednesday occurrence — the base event's other occurrences stay independent.

**Calendar inherit.** Calendars carry a `default_is_goal` boolean. New events created in a calendar with `default_is_goal=true` get `is_goal=true` at creation time (via `eventDialog:buildFields` pre-fill for dialog creates, and an `event:created` listener for drag-create/paste/API creates). Existing events are NOT retroactively updated when the flag flips.

**Self-contained click.** The checkbox lives inside the event block's DOM. Its `pointerdown` and `click` handlers both call `e.stopPropagation()`, which is sufficient to block both the container's drag listener (`interaction/drag.js`) and the block's own `onClick` (which opens the dialog). No core changes were needed.

**Animation.** Setting `animation_style` ∈ `off | subtle | celebratory` (default `subtle`). On tick, a CSS class is added to the checkbox wrap and removed on `animationend`. The check stroke draws via `stroke-dashoffset`, the wrap scale-bounces; celebratory adds a 4-particle confetti burst via pseudo-elements.

**Settings (extension-scoped, via `calendar.registerSettings('Goals', …)`):**

| Key | Default | Purpose |
|---|---|---|
| `animation_style` | `'subtle'` | `off` / `subtle` / `celebratory` |
| `strike_through_title` | `true` | Strike-through completed event titles |
| `copy_completion_on_paste` | `false` | Preserve completion across copy/paste |
| `show_checkbox_on_storage` | `true` | Render checkbox on storage-area events |
| `hide_checkbox_on_micro` | `true` | Hide checkbox on events < 16px tall |
| `confirm_uncomplete` | `false` | Confirm before unticking a completed goal |

**Copy/paste integration.** The extension listens to `event:beforeCopy` (emitted by `util/copy-helpers.js::stripMeta`) and, when `copy_completion_on_paste` is OFF, clears `extra_data.goals.completions` from the copy. Every copy path — clipboard, templates, copy-to-day, copy-to-storage — goes through `stripMeta`, so a single listener handles all of them.

**Search scopes.** Three goal scopes are registered via `search:registerScope` with `filter: (event, active) => …`: `is_goal`, `completed`, `uncompleted`. Each is OFF by default; turning one ON restricts results to events matching the predicate. They share the same dynamic-filter mechanism as the storage scope.

---

## Interaction Zones

Actions declare which **zone(s)** they fire in. Zones are hierarchical (e.g. `sidebar/calendarList` is a child of `sidebar`). When a keyboard combo fires, only actions whose zone matches the current `activeZone` (or is `global`) are dispatched.

- **`global`** — fires everywhere, including in text inputs (undo, settings, palette)
- **`mainView`** — event navigation, quick edit, view switching
- **`sidebar`** — shared sidebar actions; children: `sidebar/calendarList`, `sidebar/searchPanel`
- **`storageArea`** — storage panel actions (tab nav, storage event nav)

**In text inputs:** bare keys type normally. `Ctrl`/`Meta` combos pass through to the zone system, but only `global`-zone actions fire. This means `Ctrl+Z` (undo, global) works in any input, while `Ctrl+C` (copy event, mainView) yields to the browser's native copy. `Escape` blurs the input.

**`mirrorOf`:** Storage navigation actions (e.g. `storage.next-event`) mirror their mainView counterparts (e.g. `event.next`). When the user changes the source action's shortcuts, the mirror updates automatically.

See `design/plan_interaction_zones.md` for the full architecture.

---

## 🔧 CLI Usage

```
calendorio --help              # Show available flags
calendorio --list-files        # List paths to all data files (aligned output)
calendorio --list-extensions   # Show extensions in load order (built-in + user)
calendorio --import events.ics # Import events from an .ics file
calendorio --export events.ics # Export all events to an .ics file
```

The config supports `~` expansion in paths (`data_dir`, `user_extensions_dir`).

### iCal Import/Export

The `ical` extension implements RFC 5545 VEVENT support with a minimal built-in parser (no dependencies). Supported subset:

- **VEVENT properties:** SUMMARY, DESCRIPTION, DTSTART, DTEND, DURATION, RRULE, EXDATE, LOCATION, URL, VALARM (TRIGGER), CATEGORIES, UID
- **Deferred:** VTODO, VJOURNAL, VFREEBUSY, VTIMEZONE (timezone-aware datetimes are converted to local time)
- **Date formats:** DATE (all-day), DATETIME (local), DATETIME with Z suffix (UTC → local conversion)
- **RRULE:** FREQ, INTERVAL, BYDAY, COUNT, UNTIL (ordinal BYDAY like `2MO` stripped to `MO`)
- **VALARM:** TRIGGER duration mapped to Calendorio reminder types (minutes/hours/days/weeks before)

**CLI (Electron):** `--import FILE.ics` reads the file and appends events to `events.json`. `--export FILE.ics` writes all events as `.ics`.

**CLI (Python):** `calendorio import FILE.ics [--calendar NAME]` and `calendorio export FILE.ics [--from DATE] [--to DATE] [--calendar NAME]`.

**GUI import:** File picker or drag-and-drop `.ics` onto the calendar area. Uses `FileReader` API (no Electron IPC needed). Confirmation prompt (configurable via `import_confirm` extension setting, default true). Calendar selection dialog with "Create new calendar" option + conflict resolution (same title + start → keep new/old/both).

**GUI export:** `Blob` + `<a download>` pattern — works in both Electron and browser mode without native file dialogs.

---

## 🌐 Browser Mode

A minimal Node.js HTTP server (`server.js`) replicates the Electron preload bridge via REST endpoints, allowing the same frontend to run in any browser.

**Architecture:** `http-backend.js` (loaded before `app.js`) detects the absence of `window.storageBackend` and creates one backed by `fetch`/`XHR` calls to `localhost`. In Electron, the module is a no-op. The server reuses the same `utils/` modules as `preload.js` — no code duplication.

**File I/O:** `readFile()` uses synchronous XHR (the existing storage layer calls it synchronously). `writeFileAtomic()` uses async fetch. Both hit `server.js` which delegates to the same `file-ops.js` atomic-write logic.

**File watching:** SSE stream at `/api/events`. The server starts `watcher.js` and pushes change events to all connected browser clients.

**Extensions:** Server resolves the dependency tree (same `extensions-loader.js`) and returns HTTP URLs. Both hard (`dependencies`) and optional (`optionalDependencies`, order-only) constraints feed the topological sort. Built-in extensions are served as static files; user extensions are proxied via `/api/user-ext/` (both `.js` and `.css` files).

**Extension CSS:** Extensions can export `css_code` (inline CSS string) and/or `css_files` (array of relative CSS file paths). Both are injected into `<head>` before `activate()` runs. CSS file paths must be relative (absolute paths and external URLs are rejected). In browser mode, the `/api/user-ext/` endpoint serves CSS files alongside JS files from the user extensions directory.

**Notifications:** Browser Notification API with permission request. Falls back silently if denied.

**Security:** All `/api/file` paths are scoped to the data directory. Path traversal attempts return 403.

---

## 🧪 Testing

### Architecture

Three test tiers, each with its own runner:

- **Unit tests (Vitest):** Pure algorithmic logic — placeholders, time-calc, recurrence, overlap, fuzzy search, keyboard collision detection, extension dependency resolution. Runs in Node with `jsdom` where DOM is needed. `test/unit/*.test.js`.
- **Electron e2e (Playwright):** Full app testing via `_electron.launch()`. Each test gets a fresh Electron instance with an isolated data directory. Tests every feature: navigation, event CRUD, quick-edit, clipboard, undo/redo, search, settings, command palette, drag, recurrence, context menus, calendars, templates, views. `test/e2e/electron/*.spec.js`.
- **Browser e2e (Selenium/geckodriver):** Tests the HTTP server mode in stock Firefox. Covers API endpoints (replaces the old bash smoke test), core UI interactions, and SSE file-change notifications. `test/e2e/browser/*.spec.js`.

### Data Isolation

Each e2e test gets its own temporary data directory:
1. `fs.mkdtempSync()` creates a unique temp dir
2. Static seed data from `test/fixtures/seed-data/` is copied in
3. `CALENDAR_DATA_DIR` env var points the app at it (highest priority in `resolveDataDir`)
4. After the test, the temp dir is deleted

This reuses the app's existing env var mechanism — no app code changes needed.

### Testing Gotchas

- **Clicking an event opens the edit dialog** (via `onEventClick` in view-callbacks.js). Tests that need to *select* without opening a dialog use `Alt+ArrowDown` keyboard navigation or `Ctrl+Click` (adds to multi-selection).
- **Resize handles overlay event blocks.** The e2e helpers use `dispatchEvent('click')` instead of mouse coordinates to bypass the 12px resize handle interception.
- **Extensions must be loaded before keyboard shortcuts work.** The Playwright fixture waits for `.undo-btn` (created by the undo extension) as a signal that all extensions have finished activating.
- **Bare keys are swallowed in inputs.** The keyboard handler passes `Enter`, `Delete`, `Shift+Arrow` etc. to the browser when an `INPUT`/`TEXTAREA`/`SELECT` is focused. Only `Ctrl`/`Meta` combos pass through, and only `global`-zone actions fire. Tests blur focused inputs after dialog interactions.

### npm Scripts

```
npm test                    # Unit tests (fast, run often)
npm run test:e2e            # Electron e2e (Playwright)
npm run test:e2e:gui        # Same, with visible window
npm run test:browser        # Firefox e2e (Selenium)
npm run test:browser:gui    # Same, with visible window
npm run test:all            # All tiers sequentially
```

Headless control: set `CALENDORIO_E2E_GUI=1` for visible windows. On headless Linux (CI), Electron tests need `xvfb-run npx playwright test`.

---
