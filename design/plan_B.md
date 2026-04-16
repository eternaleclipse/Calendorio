# Calendar App -- Implementation Plan (Plan B)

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

- **Frontend**: Pure HTML/CSS/vanilla JS with ES modules. No build step. This is the calendar itself -- all rendering, interaction, and state management happen here.
- **Storage abstraction**: `storage.js` defines the interface (`readEvents()`, `writeEvents()`, `readGroups()`, etc.). Platform-specific backends implement it. This keeps the calendar code portable.
- **Electron (PC)**: Loads `index.html` directly. `preload.js` exposes Node.js `fs` operations via `contextBridge`. File watching via `fs.watch` or `chokidar` for sync detection.
- **Capacitor (Android, later)**: Wraps the same HTML/CSS/JS. Uses the `@capacitor/filesystem` plugin for file access. The data path is configurable (not hardcoded).
- **Python CLI**: Separate optional tool. Reads/writes the same JSON files. Completely independent from the GUI.

## Environment

Arch Linux, `yay` for system packages. Electron installed via `npm`. No venv needed for the GUI -- it's all JS/Node. Python venv only if/when we build the CLI.

## Project Structure

```
calendar-app/
  package.json                    # Electron dependency + scripts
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
      storage.js                 # Storage interface + Electron backend
      state.js                   # Reactive store (subscribe/set pattern)
      views/
        week.js                  # Week view (7 day columns)
        day.js                   # Day view (1 day column)
      components/
        time-grid.js             # Shared 24h vertical grid
        day-column.js            # Single day column with event positioning + overlap
        event-block.js           # Single event rectangle (colored, labeled)
        event-dialog.js          # Create/edit event modal
        color-picker.js          # Hex input, saved colors, recent, native picker
        group-panel.js           # Sidebar: group tree with visibility toggles
        header-bar.js            # Date navigation, view switcher, today button
      interaction/
        drag.js                  # Pointer-event based: drag-to-move, drag-to-resize
      util/
        date.js                  # Date math, formatting, week numbers
        time-calc.js             # 2-of-3 resolution (start/end/duration)
        overlap.js               # Event overlap column-packing algorithm
        dom.js                   # Element creation helpers

  data/                          # Default data directory (path configurable)
    events.json
    groups.json
    settings.json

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
      "color": "#3b82f6",
      "description": "Markdown text",
      "location": null,
      "web_link": null,
      "reminders": [{"minutes_before": 30}],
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

**2-of-3 time model**: `defined_by` tracks which two fields are the source of truth. The third is computed by `time-calc.js` at read time, never persisted as authoritative. The UI shows all three but grays out the derived one.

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

## Storage Abstraction

```javascript
// storage.js - the interface that the calendar code calls
const storage = {
  async load()                    // Read all JSON files, return {events, groups, settings}
  async saveEvents(events)        // Write events.json (atomic: write tmp + rename)
  async saveGroups(groups)        // Write groups.json
  async saveSettings(settings)    // Write settings.json
  onExternalChange(callback)      // Register callback for file changes (sync detection)
};
```

Electron backend (in `preload.js` via `contextBridge`):
- `readFile(path)` / `writeFileAtomic(path, data)` -- atomic = write to `.tmp`, then rename
- `watchDir(path, callback)` -- `fs.watch` on the data directory
- `getDataDir()` -- from command-line arg, env var, or default `~/.calendar-app/data`

The frontend's `storage.js` calls `window.storageBackend.*` (exposed by preload). When we add Capacitor for Android, we write a different backend that provides the same `window.storageBackend` interface using `@capacitor/filesystem`.

## Phase 1 -- MVP

A usable calendar for daily use on the PC.

1. **Project scaffold** -- `package.json`, `main.js`, `preload.js`, directory structure, seed data files
2. **Storage layer** -- `storage.js` + Electron backend in `preload.js` (atomic writes, file watching)
3. **State store** -- `state.js`: reactive subscribe/set pattern. On load, reads all data via storage. Re-renders subscribers on changes.
4. **time-calc.js** -- 2-of-3 resolution logic. Unit-testable pure function: given `defined_by` + the two values, compute the third.
5. **Time grid + day column** -- Core rendering: CSS Grid 24h vertical grid, event blocks positioned absolutely, overlap column-packing algorithm
6. **Week view + day view** -- Using shared time-grid/day-column components
7. **Header bar** -- Date navigation (prev/next/today), view switcher (day/week), current date display
8. **Event dialog** -- Create (click empty time slot) and edit (click event). Fields: title, start/end/duration with 2-of-3 radio, group dropdown, color, all-day toggle, description
9. **Color picker** -- Hex text input, saved color palette, recent colors row, native `<input type="color">` fallback
10. **Group panel** -- Sidebar: group tree, visibility eye-icon toggles (parent propagates to children), create/edit/delete groups
11. **Drag interaction** -- Pointer events: drag middle = move (keep duration), drag top edge = change start (keep end), drag bottom edge = change end (keep start). Snap to 15-min grid.
12. **Responsive basics** -- Sidebar collapses to hamburger on narrow screens

**Deferred**: Recurrence, month/N-day views, saved views, CLI, Android/Capacitor, notifications, group events, indexed repeats, free-scroll, RTL days, multi-day display toggle, Google Calendar.

## Future Phases (brief)

- **Phase 2**: Recurrence engine, month view, N-day view, saved views, indexed repeating events, Python CLI
- **Phase 3**: Android via Capacitor, mobile touch interactions (long-press drag, edit-mode buttons), reminders/notifications
- **Phase 4**: PowerPoint-style event grouping, visual event splitting around overlaps, configurable week start / day order / free-scroll
- **Phase 5**: Google Calendar read-only subscription, file attachments, sync conflict resolution, per-year file splitting

## Verification

1. `npm start` -- Electron opens the app window
2. Create a calendar group via the sidebar
3. Create an event by clicking a time slot in week view
4. Edit the event (click it), change color, change times
5. Drag the event to a new time slot -- verify it saves
6. Resize the event by dragging its bottom edge
7. Switch between day and week views
8. Toggle group visibility -- events hide/show
9. Manually edit `data/events.json` externally (simulating sync) -- verify the app detects the change and refreshes

## Critical Files

- `frontend/js/util/time-calc.js` -- 2-of-3 resolution, the core domain logic
- `frontend/js/storage.js` + `preload.js` -- atomic writes, file watching, the portability layer
- `frontend/js/components/day-column.js` -- overlap layout, the hardest rendering piece
- `frontend/js/interaction/drag.js` -- pointer event handling for move/resize
