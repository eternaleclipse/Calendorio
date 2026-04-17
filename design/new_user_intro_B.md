# Calendorio — Features & Keyboard Shortcuts

A power-user's local calendar app with full keyboard control and extensible architecture.

---

## 📅 Events

### Event Creation
- **Click on empty space** in any calendar view → event dialog opens
  - Default: starts at current time, 1-hour duration
  - Can be created as all-day event by clicking in the all-day section
  - Default duration and time-definition method (start+duration vs start+end) configurable in settings

### Event Editing
- **Select an event, press `Enter` or `e`** → edit dialog opens
  - Edit title, description, start/end time, duration, calendar, color, reminders
  - Event type toggles: Uncertain (wobbly edge), Background/Theme (transparent)
  - Recurrence rules with dynamic placeholders (see Repeating Events below)
- **Drag event**: Changes start and end time, preserving duration
  - Auto-scroll when dragging to edge of viewport (3-second delay configurable)
  - Press `Esc` during drag to cancel
- **Drag event edges** (PC only): Resize by dragging top/bottom edge
  - Top edge: alters start, keeps end time
  - Bottom edge: alters end, keeps start time
  - Edge-detection area configurable (depends on event height)

### Event Actions
- **Delete**: Select event, press `Delete` or `Backspace` → moves to trash (recoverable)
- **Duplicate**: Select event, press `Ctrl+D` → creates a copy with "(copy)" suffix
- **Right-click context menu**:
  - Duplicate event
  - Copy to tomorrow (same time)
  - Copy to another date (date picker)
  - Save as template (stored in `templates.json`)
  - Delete

### Event Properties
- **All-day events**: Defined by start at 00:00 and end at 23:59
- **Multi-day events**: Display inline in time grid or show in all-day row (configurable per event)
- **Uncertain events**: Wobbly/wavy edge visual indicator (CSS filter-based)
- **Background/Theme events**: Transparent with border only
- **Break events**: Special "break" flag splits duration-defined events, leaving total duration unchanged
  - Breaks only affect duration-defined events (start+duration or end+duration)
  - Fixed-boundary events (start+end) ignore breaks
- **Color**: Customizable per event (or inherit from calendar default)
- **Reminders**: Notifications at specified intervals (desktop or mobile)

### Repeating Events
- **Occurrence numbering**: Title can use `%d` placeholder (→ `1`, `2`, `3`, ...)
  - Example: "Lesson %d" → "Lesson 1", "Lesson 2", etc.
  - Occurs in title rendering; each recurrence instance has its index
- **Placeholders**: Also supports `{{%d + 2}}`, `{{week_number}}`, `{{yyyy}}`, `{{mm}}`, `{{day_name}}`, etc.
  - Example: "Week {{%d}} - {{day_name}}" → "Week 1 - Monday", "Week 2 - Tuesday", etc.
- **Dynamic forking**: "Apply changes from this occurrence onward" forks the series; `starting_index` adjusts numbering
- **Recurrence**: Repeat daily/weekly/monthly/yearly with custom end conditions

---

## 🗓️ Calendar Management

### Multiple Calendars
- Create calendar hierarchies: "Health", "Health/Sport", "Health/Cooking", etc.
- Each calendar has:
  - Default color (events inherit if no explicit color set)
  - Default reminders (events inherit if no explicit reminder set)
  - Visibility toggle (hide entire subtree by toggling parent)
- **Path-based inheritance**: Toggling a group hides all child calendars

### Calendar Actions (Right-Click)
- **Copy day to tomorrow**: Duplicate all events on this day
- **Copy day to another date**: Picker opens for target date
- **Save day as template**: Stores all events from this day
- (Week view: "Copy week to next week", etc.)

---

## 🎮 Navigation & Shortcuts

### View Switching
| Shortcut | Action |
|----------|--------|
| `d` | Day view |
| `3` | N-day view (default 3 days) |
| `w` | Week view |
| `m` | Month view |

### Date Navigation
| Shortcut | Action |
|----------|--------|
| `t` | Go to today |
| `Shift+←` / `h` | Previous (view unit — day/week/month) |
| `Shift+→` / `l` | Next (view unit — day/week/month) |
| `←` / `Shift+H` | Previous day (also selects first event on that day) |
| `→` / `Shift+L` | Next day (also selects first event on that day) |
| `Ctrl+J` | Scroll view down |
| `Ctrl+K` | Scroll view up |

### Event Selection
| Shortcut | Action |
|----------|--------|
| `↓` / `j` | Select next event |
| `↑` / `k` | Select previous event |
| `Tab` | Next event (same day) |
| `Shift+Tab` | Previous event (same day) |
| `Esc` | Deselect event |
| `e` / `Enter` | Edit selected event |
| `Ctrl+D` | Duplicate event |
| `Delete` / `Backspace` | Delete event (moves to trash; next event auto-selected) |
| `Space` | Create event on current day (works even if event selected) |

### Quick Event Editing
| Shortcut | Action |
|----------|--------|
| `Shift+↑` | Move event 15 min earlier |
| `Shift+↓` | Move event 15 min later |

**Step size**: Configurable in Settings (default 15 minutes)

### Sidebar & Display
| Shortcut | Action |
|----------|--------|
| `b` | Toggle sidebar |
| `r` | Refresh view (reload from disk) |

---

## 🔍 Search & Find

### Search Events
| Shortcut | Action |
|----------|--------|
| `/` / `Ctrl+F` | Focus search panel |
| `Ctrl+P` | Goto event (search with focus) |
| `Ctrl+Shift+F` | Search events (regex mode) |

**Search Features:**
- Fuzzy search (ON by default) → type `mtng` finds "Meeting"
- Regex search (OFF by default, mutually exclusive with fuzzy)
- Scope toggles:
  - `Title` (ON)
  - `Description` (OFF)
  - `Date` (OFF)
  - `Calendar` (OFF)
  - Trash events (OFF)
- Keyboard navigation: ↑↓ arrows, Enter to jump
- Sorting: Closest to "now"; future soonest-first, past most-recent-first

### Search Scope (Chord)
| Shortcut | Action |
|----------|--------|
| `Ctrl+K` then `T` | Toggle Title scope |
| `Ctrl+K` then `S` | Toggle Description scope |
| `Ctrl+K` then `D` | Toggle Date scope |
| `Ctrl+K` then `C` | Toggle Calendar scope |

### Goto Date
| Shortcut | Action |
|----------|--------|
| `Ctrl+G` | Open goto-date mode |

Supports formats: `:YYYY-MM-DD`, `:YYYY/MM/DD`, `:YYYY.MM.DD`, `:YYYYMMDD`, `:YYYY-Www-DayName`

---

## 🔄 Undo & Redo

| Shortcut | Action |
|----------|--------|
| `Ctrl+Z` | Undo (hard) |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo |
| `Ctrl+U` | Soft undo (includes navigation & selection) |
| `Ctrl+Shift+U` | Soft redo |

**Features:**
- Toast notification after each undo/redo
- Age prompt for actions older than 2 minutes (configurable)
- Max 100 entries
- Header buttons: Undo (↩) and Redo (↪) in top bar
- Optional persistence to `undo_stack.json` across restarts

---

## 📋 Selection & Grouping

### Multi-Select
- Hold `Ctrl` + use arrow keys + press Space to add to selection
- Or `Ctrl+Click` individual events
- Right-click → "Group" (on PC) or "Group Items" button (on mobile)

| Shortcut | Action |
|----------|--------|
| `Ctrl+G` | Group selected events |
| `Ctrl+Shift+G` | Ungroup selected events |

### Grouped Events
- Move entire group at once (preserves internal structure)
- Duplicate, copy to tomorrow, save as template
- Right-click grouped event → "Ungroup"

---

## 🛠️ Advanced Features

### Command Palette
| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+P` | Open command palette |

**Features:**
- Fuzzy-searchable list of all available actions
- Enter to execute, ↑↓ arrows to navigate
- Useful for discovering actions and alternatives

### Movable & Resizable Dialogs
- Click and drag title bar to move any dialog
- Drag edges/corners to resize
- 🔄 button resets position to default
- Settings → Debug → Reset all popup locations

### Searchable GUIs
- Any dialog with a list has a search box
- `Ctrl+F` focuses the search box
- Real-time filtering with match highlighting
- Shows "No results" if nothing matches

### Workspaces
| Shortcut | Action |
|----------|--------|
| `Ctrl+Alt+P` | Open/save workspace (fuzzy-find) |

Save current view state (view type, visible calendars, scroll position) and switch between workspaces.

---

## 🗑️ Trash & Recovery

- **Soft delete**: Deleted events/calendars move to `deleted/` (recoverable)
- **Open trash**: View, search, and restore deleted events
- **Permanent delete**: Remove from trash permanently
- Right-click on trash for full search support

---

## 📱 Mobile & Responsive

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

### Settings Dialog (`Ctrl+,`)
- Week start day (Sun/Mon/etc)
- Time format (12h/24h)
- Date order (Year/Month/Day, Day/Month/Year, Month/Day/Year)
- Date separator (/, -, .)
- Day start hour
- Default view
- Quick-edit step size
- Default event duration
- Save last view (restore on startup)
- Save last date (restore on startup)
- Confirm before deleting events (default: off)
- Add "(copy)" suffix on duplicate (default: on)
- Break event display: title or time-only per segment
- Undo stack age prompt threshold
- Undo stack persistence

**Extensions tab**: Shows all loaded extensions (name and status)

### Keyboard Shortcuts Dialog (`Shift+?`)
- View all actions grouped by category
- Add/remove/reset keyboard combos for any action
- Collision detection: ⚠ badge if 2 actions share a shortcut
- Undo shortcut changes with `Ctrl+Z`
- Shortcuts saved to `keyboard_shortcuts.json` in the data directory

### Themes & Colors
- Dark theme by default (customizable)
- All colors via CSS custom properties
- Per-event color picker with presets (recently used, common colors)
- Calendar default color inheritance

---

## 🚀 Power-User Features

### Break Events (Duration Logic)
**Scenario**: "Study for 4 hours with a 30-minute break in the middle"

1. Create event "Study Session": start 10:00, duration 4 hours (ends 14:00)
2. Create break event "Lunch": 12:00–12:30, mark as `is_break: true`
3. **Result**: Study Session visually splits around break; total duration stays 4 hours, end time shifts to 14:30

**Constraint**: Only works for duration-defined events (start+duration or end+duration). Fixed-boundary events (start+end) are unaffected.

### Event Definition Models
Each event is defined by exactly 2 of {start, end, duration}:
- **start + duration** (default): Knows when it starts and how long it lasts
- **start + end** (fixed): Knows exact start and end; duration calculated
- **end + duration**: Knows when it ends and how long it lasts

Useful for:
- *Start + duration*: "I need 2 hours starting now" (end can shift if breaks added)
- *Start + end*: "Meeting from 2pm–3pm" (fixed, breaks don't extend end time)
- *End + duration*: "Deadline at 5pm; work takes 2 hours" (start at 3pm)

### RTL (Right-to-Left) Support
- Auto-detects language based on first character
- Per-element RTL/LTR (Hebrew title, English description each render correctly)

### Extension System
- **Base app**: Slim core with hooks
- **Built-in extensions**: undo/redo, command palette, search panel, refresh watcher, event modifiers
- **User extensions**: Can add custom extensions by editing `extensions.json` in data directory
- Extension API: bus events, action registration, DOM manipulation, storage hooks

---

## 🔧 CLI Usage

```
# List paths to all data files (settings.json, events.json, etc.)
calendorio --list-files
```

---

## 🚀 Getting Started

1. **Create a calendar**: "Personal", "Work", "Health"
2. **Create your first event**: Click on a time slot
3. **Set a reminder**: Edit event → set notification
4. **Customize shortcuts** (`Shift+?`): Rebind any action to your preferred keys
5. **Configure settings** (`Ctrl+,`): Week start, time format, view preferences
6. **Explore search** (`/`): Try fuzzy-finding past events
7. **Use undo** (`Ctrl+Z`): Experiment freely; undo is always available

---

## 📖 Philosophy

**Every action accessible by keyboard.** Mouse is optional.
**Local-first.** No server, no sync complexity—external tools (Syncthing, Dropbox) handle sync.
**Extensible.** Custom extensions add features without bloating the core.
**Powerful but approachable.** Start simple, discover advanced features gradually.
