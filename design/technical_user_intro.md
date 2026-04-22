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
- Touch-friendly event creation and editing
- Mobile gestures for event operations (click-and-hold for multi-select)

### Platform-Specific
- Desktop notifications (Linux: `notify-send`, macOS/Windows: native)
- Android: native notification integration via Capacitor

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
  - (boolean): Restore last view on startup (default ON)
  - (boolean): Restore last selected day on startup (default OFF)
  - (boolean): Free-scroll mode (default OFF)
  - (boolean): RTL day order (default OFF)
  - Scroll step for Ctrl+J/K in px (default 200)
- **Events**:
  - Quick-edit step size in minutes (default 15)
  - Ctrl+Shift+Arrow move distance: always one week / one view period (default: week)
  - Event creation snap grid in minutes (default 15) — also used for drag-to-create preview alignment
  - Default defined-by for new events: start+duration / start+end / end+duration (default start+duration)
  - (boolean): Confirm before delete (default OFF)
  - (select): At view boundary: jump to next/previous period (default) / stop / wrap to first or last event in view
  - When no event is selected and today is in view, ↓/↑ anchor from the current time (first event after/before "now")
  - (boolean): Auto-select first event on day/week navigation (default ON)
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
  - Hour height / zoom in px (default 72) — adjustable via `+`/`-` (numpad), `Ctrl+Scroll`, or Settings
  - Toast notification duration in ms (default 3,000)
  - Search max results shown (default 50)
  - Search date range default in ± days (default 7)
  - Search date range: recurring events — each occurrence / base event only (default: each)
  - (boolean): Include hidden calendars in search (default ON)
  - Event block minimum height in px (default 18)
  - Validation error dismiss timeout in ms (default 4,000)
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

The Settings dialog is organized into tabs (General, Logging, Extensions). Each tab has collapsible sections with chevron headers. Searchable: Ctrl+F or just start typing to filter settings by label — non-matching fields are hidden, matching sections auto-expand, and the dialog switches to the tab with matches. Keyboard: Arrow Left/Right switches tabs, Page Up/Down jumps between section headers, Enter/Space toggles collapse on a focused header.

### Themes & Colors

- Dark theme by default (customizable) **!not implemented yet!**
- All colors via CSS custom properties **!not implemented yet!**
- Per-event color picker with presets (recently used, common colors)
- Each event defaults to inherit the color from the calendar it is assigned to.
- And calendars inherit from each other (e.g. "Local/Health/Sport" inherits its color from "Local/Health", which inherits from "Local").
  - That is, they inherit the color only if no color was chosen manually.

---

## 🚀 Power-User Features

### Logging

Calendorio writes structured logs to daily files (`calendorio-YYYY-MM-DD.log`) in a configurable directory.

**Log levels** (configurable in Settings > Logging):

| Level | What gets logged |
|-------|-----------------|
| Off | Nothing |
| Minimal | App startup, loaded extensions, shutdown |
| Normal (default) | + Event create/edit/delete, navigation, undo/redo |
| Verbose | + Event data details, file I/O, popup open/close |
| Debug | + All bus events with full data |

Errors and crashes are always logged regardless of level (unless Off).

**Configuration:**
- **Log level**: Settings > Logging > Log level
- **Log directory**: Settings > Logging > Log directory (relative to data dir, or absolute path; default: `logs/`)
- Level changes take effect immediately; directory changes apply on next restart

**For extension authors:**
- Use `calendar.createLogger('my-ext')` to get a scoped logger
- Returns `{ info, warn, error, debug }` — each writes to the log file and console

---

---

## 🔍 Search Design Decisions

**Hidden ≠ deleted.** Hidden-calendar events are fully functional — just not rendered in the grid. They can be navigated to, edited, and right-clicked from search results. Deleted events are in trash: read-only, no navigation, no context menu.

**Recurring events in date range search.** Two modes (setting: `search_date_range_recurrence`):
- `"each"` (default): expands recurring events into individual occurrences within the range. Uses `getExpandedEvents()` — a general form of `getVisibleEvents()` without the calendar-visibility filter. Each occurrence appears as a separate result with its own date and expanded title (e.g., "Lesson 5").
- `"base"`: checks only the parent event's start date. Faster but misses occurrences that fall in the range when the parent started outside it.
- Trash/deleted events always use base mode (trash is for recovery, not browsing).

**`getExpandedEvents(rangeStart, rangeEnd, { includeHidden })`** is the generalized expansion function in `state.js`. `getVisibleEvents` is now a thin wrapper: `getExpandedEvents(start, end, { includeHidden: false })`.

---

## ⚠️ Known Limitations

**Keyboard shortcuts in text inputs.** When focus is in an `INPUT`/`TEXTAREA`/`SELECT`, bare keys type normally. `Ctrl`/`Meta` combos dispatch as app shortcuts **except** the 6 universal text editing shortcuts (`Ctrl+A/C/V/X/Z/Y`), which the browser handles natively. This means `Ctrl+B` (scope chord), `Ctrl+Enter` (select all results), and other app shortcuts work inside the search input. `Escape` blurs the input.

---

## 🔧 CLI Usage

```
calendorio --help              # Show available flags
calendorio --list-files        # List paths to all data files (aligned output)
calendorio --list-extensions   # Show extensions in load order (built-in + user)
```

The config supports `~` expansion in paths (`data_dir`, `user_extensions_dir`).

---

## 🌐 Browser Mode

A minimal Node.js HTTP server (`server.js`) replicates the Electron preload bridge via REST endpoints, allowing the same frontend to run in any browser.

**Architecture:** `http-backend.js` (loaded before `app.js`) detects the absence of `window.storageBackend` and creates one backed by `fetch`/`XHR` calls to `localhost`. In Electron, the module is a no-op. The server reuses the same `utils/` modules as `preload.js` — no code duplication.

**File I/O:** `readFile()` uses synchronous XHR (the existing storage layer calls it synchronously). `writeFileAtomic()` uses async fetch. Both hit `server.js` which delegates to the same `file-ops.js` atomic-write logic.

**File watching:** SSE stream at `/api/events`. The server starts `watcher.js` and pushes change events to all connected browser clients.

**Extensions:** Server resolves the dependency tree (same `extensions-loader.js`) and returns HTTP URLs. Built-in extensions are served as static files; user extensions are proxied via `/api/user-ext/`.

**Notifications:** Browser Notification API with permission request. Falls back silently if denied.

**Security:** All `/api/file` paths are scoped to the data directory. Path traversal attempts return 403.

---
