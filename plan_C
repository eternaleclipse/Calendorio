# Calendar App -- Implementation Plan (Plan C)

## Context

Build a personal calendar app with an HTML/CSS/JS GUI, JSON file-based storage, and external file sync (e.g. Syncthing). The app must be fully self-contained on each device -- PC and phone, no network required, all data local. The full feature set is in `/home/me/tmp/claude_questions/plan`.

## Architecture

```
+-------------------------------------------+
|  Electron (PC) / Capacitor (Android)      |
|  +-------------------------------------+  |
|  |  HTML / CSS / vanilla JS            |  |
|  |  (calendar UI, views, interaction)  |  |
|  +-------------------------------------+  |
|  |  storage.js  (abstract interface)   |  |
|  +-------------------------------------+  |
|  |  Platform backend:                  |  |
|  |    Electron: Node.js fs             |  |
|  |    Android:  Capacitor Filesystem   |  |
|  +-------------------------------------+  |
+-------------------------------------------+
         |
    JSON files on disk  <-- synced by Syncthing
```

**No server. No HTTP. No Python backend.** The app reads/writes JSON files directly via the platform's filesystem API. Everything runs locally.

- **Frontend**: Pure HTML/CSS/vanilla JS with ES modules. No build step.
- **Storage abstraction**: `storage.js` defines the interface. Platform backends implement it. Calendar code is portable.
- **Electron (PC)**: `preload.js` exposes Node.js `fs` via `contextBridge`. File watching via `fs.watch`.
- **Capacitor (Android, later)**: Same HTML/CSS/JS, swaps storage backend to `@capacitor/filesystem`. Data path is configurable. Not married to Capacitor -- code stays generic enough to swap to a custom WebView bridge if needed.
- **Python CLI**: Separate optional tool (Phase 2+). Reads/writes same JSON files.

## Environment

Arch Linux, `yay` for system packages. **Will not auto-install anything** -- will prompt user to install missing packages (npm, electron, etc.) manually.

## Project Structure

```
calendar-app/
  package.json                    # Electron + vitest dependencies, scripts
  main.js                        # Electron main process
  preload.js                     # Exposes fs ops to renderer via contextBridge

  frontend/
    index.html                   # Single-page app shell
    css/
      main.css                   # Layout, CSS variables, theming
      calendar.css               # Time grid, event blocks, day columns
      components.css             # Modal, color picker, sidebar, forms
      mobile.css                 # Responsive overrides
    js/
      app.js                     # Init, view routing, keyboard shortcuts
      storage.js                 # Storage interface + high-level operations
      state.js                   # Reactive store (subscribe/set pattern)
      views/
        week.js                  # Week view (7 day columns)
        day.js                   # Day view (1 day column)
        (more views in later phases: month, nday, etc.)
      components/
        time-grid.js             # Shared 24h vertical grid
        day-column.js            # Single day column with event positioning + overlap
        event-block.js           # Single event rectangle (colored, labeled)
        event-dialog.js          # Create/edit event modal
        color-picker.js          # Hex input, saved colors, recent, native picker
        group-panel.js           # Sidebar: group tree with visibility toggles
        header-bar.js            # Date navigation, view switcher, today button
        (more components later: sync-banner, trash-view, etc.)
      interaction/
        drag.js                  # Pointer-event based: drag-to-move, drag-to-resize
        (more later: touch.js for mobile long-press/edit-mode)
      util/
        date.js                  # Date math, formatting, week numbers
        time-calc.js             # 2-of-3 resolution (start/end/duration)
        overlap.js               # Event overlap column-packing algorithm
        dom.js                   # Element creation helpers

  data/                          # Default data directory (path configurable)
    events.json
    groups.json
    settings.json
    deleted/                     # Recycle bin
      events.json                # Soft-deleted events
      groups.json                # Soft-deleted groups

  test/
    time-calc.test.js            # Unit tests for 2-of-3 resolution
    overlap.test.js              # Unit tests for overlap algorithm
    storage.test.js              # Unit tests for storage operations
    state.test.js                # Unit tests for reactive store

  cli/                           # Optional, separate Python CLI (Phase 2+)
    cli.py
    requirements.txt
```

## Data Model

### events.json

```json
{
  "events": [
    {
      "id": "uuid",
      "title": "Study session",
      "group_id": "uuid-of-group",
      "start": "2026-04-12T09:00:00",
      "end": "2026-04-12T13:00:00",
      "duration_minutes": 240,
      "defined_by": ["start", "duration"],
      "start_tz": "Asia/Jerusalem",
      "end_tz": null,
      "all_day": false,
      "color": null,
      "description": "Markdown text",
      "location": null,
      "web_link": null,
      "reminders": null,
      "recurrence": null,
      "group_event_id": null,
      "multi_day_display": "inline",
      "created_at": "2026-04-12T08:00:00Z",
      "updated_at": "2026-04-12T08:00:00Z"
    }
  ],
  "version": 1
}
```

**2-of-3 time model**: `defined_by` tracks which two fields are source of truth. The third is computed by `time-calc.js` at read time.

**Inheritance via null**: `color: null` means "inherit from group's `default_color`". `reminders: null` means "inherit from group's `default_reminders`". Only when the user explicitly overrides does the event store its own value. This way, changing a group's default color/reminders automatically updates all events that haven't overridden it.

Resolution at render time: `event.color ?? group.default_color ?? fallbackColor`.

### groups.json

```json
{
  "groups": [
    {
      "id": "uuid",
      "name": "Health",
      "parent_id": null,
      "path": "Health",
      "default_color": "#10b981",
      "default_reminders": [{"minutes_before": 30}],
      "sort_order": 0,
      "visible": true
    }
  ],
  "version": 1
}
```

Flat list with `parent_id` forming a tree. `path` is denormalized for display ("Health/Sport"). Toggling a parent propagates to children.

### settings.json

```json
{
  "week_start_day": 0,
  "default_view": "week",
  "day_start_hour": 7,
  "time_format": "24h",
  "saved_colors": [],
  "recent_colors": [],
  "version": 1
}
```

### deleted/events.json and deleted/groups.json

Same schema as the main files. When the user deletes an event or group, it moves here rather than being destroyed. A "Trash" view in the UI lets users restore or permanently delete items. Structure:

```json
{
  "events": [
    {
      "...all original fields...",
      "deleted_at": "2026-04-12T15:00:00Z"
    }
  ],
  "version": 1
}
```

## Storage Abstraction

Two layers: a **low-level backend** (platform-specific file I/O) and a **high-level storage API** (business operations the calendar code calls).

### Low-level backend (`window.storageBackend`, provided by preload.js)

```javascript
// Exposed via contextBridge in Electron, or Capacitor plugin on Android
window.storageBackend = {
  readFile(path)                  // Returns string contents
  writeFileAtomic(path, data)     // Write to .tmp, then rename. File-lock if OS supports it.
  watchDir(path, callback)        // Notify on external file changes
  getDataDir()                    // Configurable: CLI arg, env var, or default
  acquireLock(path)               // Advisory file lock (flock on Linux)
  releaseLock(path)               // Release advisory lock
};
```

Atomic writes: write to `<path>.tmp`, then `rename()` over the original. This prevents partial reads. Advisory file locking (`flock`) wraps each write to prevent concurrent writes from the CLI or another instance.

### High-level storage API (`storage.js`)

```javascript
const storage = {
  // Bulk operations (read/write whole files)
  async load()                     // Read all JSON files, return {events, groups, settings}
  async saveEvents(events)         // Atomic write events.json (with lock)
  async saveGroups(groups)         // Atomic write groups.json (with lock)
  async saveSettings(settings)     // Atomic write settings.json (with lock)

  // Granular operations (wrappers with potential caching)
  async addEvent(event)            // Load events, append, save
  async updateEvent(id, changes)   // Load events, find+merge, save
  async deleteEvent(id)            // Move from events.json to deleted/events.json
  async restoreEvent(id)           // Move from deleted/events.json back to events.json
  async permanentlyDeleteEvent(id) // Remove from deleted/events.json

  async addGroup(group)
  async updateGroup(id, changes)
  async deleteGroup(id)            // Move to deleted/groups.json; reassign or move child events
  async restoreGroup(id)

  // Sync detection
  onExternalChange(callback)       // Called when file watcher detects a change
};
```

**Sync change behavior**: When an external file change is detected (e.g. Syncthing updated the JSON), the app does NOT silently auto-refresh. Instead, it shows a notification bar (like Trello's "Board updated" banner) that says "External changes detected" with a "Refresh" button. The user clicks to reload. This avoids confusion if the user is mid-edit, and gives us room to add conflict resolution later (like Jupyter's "choose disk or current state" prompt).

## Testing

**Unit tests with Vitest**: Fast, modern, native ES module support, no build step required.

- `test/time-calc.test.js` -- 2-of-3 resolution: all combinations of defined_by, edge cases (midnight crossing, zero duration)
- `test/overlap.test.js` -- column-packing: no overlap, 2-way overlap, 3+ way, all-day events
- `test/storage.test.js` -- atomic write, add/update/delete wrappers, trash operations
- `test/state.test.js` -- subscribe, set, notification, multiple subscribers

Run: `npx vitest` (or `npm test`).

E2E tests (Playwright + Electron) deferred to Phase 2 -- unit tests cover the critical logic first.

## Phase 1 -- MVP

A usable calendar for daily use on the PC.

1. **Project scaffold** -- `package.json` (electron, vitest), `main.js`, `preload.js`, directory structure, seed data files with empty arrays
2. **Storage layer** -- Low-level backend in `preload.js` (atomic writes, file locking, file watching). High-level `storage.js` with load/save + granular add/update/delete wrappers. Trash (deleted/) operations.
3. **State store** -- `state.js`: reactive subscribe/set. On load, reads all data via storage. Subscribers re-render on changes.
4. **time-calc.js** -- 2-of-3 resolution. Pure function. **Write unit tests first** (the one piece of logic that must be right before anything else works).
5. **overlap.js** -- Column-packing algorithm for overlapping events. Pure function. Unit tested.
6. **Time grid + day column** -- Core rendering: CSS Grid 24h vertical grid, event blocks positioned absolutely using overlap layout.
7. **Week view + day view** -- Using shared time-grid/day-column components.
8. **Header bar** -- Date navigation (prev/next/today), view switcher (day/week), current date display.
9. **Event dialog** -- Create (click empty time slot) and edit (click event). Fields: title, start/end/duration with 2-of-3 radio, group dropdown, color (null = inherit / override), all-day toggle, description.
10. **Color picker** -- Hex text input, saved color palette, recent colors row, native `<input type="color">`.
11. **Group panel** -- Sidebar: group tree, visibility toggles (parent propagates to children), create/edit/delete groups with default color/reminders.
12. **Drag interaction** -- Pointer events: drag middle = move (keep duration), drag top edge = change start (keep end), drag bottom edge = change end (keep start). Snap to 15-min grid.
13. **Sync notification banner** -- File watcher detects external changes, shows "Changes detected - Refresh" bar.
14. **Responsive basics** -- Sidebar collapses to hamburger on narrow screens.
15. **Unit tests** -- time-calc, overlap, storage, state.

**Deferred**: Recurrence, month/N-day views, saved views, CLI, Android/Capacitor, notifications, group events, indexed repeats, free-scroll, RTL days, multi-day display toggle, Google Calendar, config file (default timezone auto-detection), E2E tests.

## Future Phases (brief)

- **Phase 2**: Recurrence engine, month view, N-day view, saved views, indexed repeating events, Python CLI, config file (default timezone), E2E tests with Playwright
- **Phase 3**: Android via Capacitor, mobile touch interactions, reminders/notifications
- **Phase 4**: PowerPoint-style event grouping, visual event splitting, week start / day order / free-scroll settings
- **Phase 5**: Google Calendar read-only subscription, file attachments, sync conflict resolution, per-year file splitting

## Verification

1. `npm test` -- all unit tests pass (time-calc, overlap, storage, state)
2. `npm start` -- Electron opens the app window
3. Create a calendar group via the sidebar
4. Create an event by clicking a time slot in week view -- verify color inherits from group
5. Edit the event, override color, change times
6. Drag the event to a new time slot -- verify it saves
7. Resize the event by dragging its bottom edge
8. Switch between day and week views
9. Toggle group visibility -- events hide/show
10. Delete an event -- verify it moves to trash, can be restored
11. Manually edit `data/events.json` externally -- verify notification banner appears, click Refresh loads changes

## Critical Files

- `frontend/js/util/time-calc.js` -- 2-of-3 resolution, the core domain logic
- `frontend/js/storage.js` + `preload.js` -- atomic writes, file locking, trash, the portability layer
- `frontend/js/components/day-column.js` -- overlap layout rendering, shared across time-grid views
- `frontend/js/interaction/drag.js` -- pointer event handling for move/resize
- `test/time-calc.test.js` -- first tests to write, validates the most critical logic
