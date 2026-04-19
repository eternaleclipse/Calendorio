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
  - Week start day
  - time format (12h/24h)
  - date order/separator (yyyy/mm/dd , dd.mm.yyyy)
  - day start hour
- **Views**:
  - Default view
  - (boolean): startup on last selected view
  - (boolean): startup on last selected day
- **Events**:
  - (hour:minute): Quick-edit step size
  - (boolean): confirm before delete
  - (boolean): event navigation jumps across views (default ON)
  - (boolean): show timezone selector in event dialog
- **Multi-day events**:
  - (boolean): Show day index suffix in all-day section
  - (boolean): Show day index suffix in regular section
- **Duplicates**:
  - (boolean): Add "(copy)" suffix on duplicate
- **Breaks**:
  - (boolean): Should show event title on every segment
- **Undo**:
  - (minutes): select how old "undo actions" should be before a prompt is given for "are you sure you wish to undo?".
  - (integer): max undo stack size (default 1,000)
  - (boolean): should save undo-stack across restarts
- **Logging**: (see Logging section below)
  - Log level
  - log directory
- **Extensions**:
  - View all loaded extensions (name and status)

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

## 🔧 CLI Usage

```
# List paths to all data files (settings.json, events.json, etc.)
calendorio --list-files
```

---
