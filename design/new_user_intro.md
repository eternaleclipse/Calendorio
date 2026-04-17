# Calendorio — Features & Keyboard Shortcuts

A power-user's local calendar app with full keyboard control and extensible architecture.

---

## 📅 Core Features

### Event Creation & Editing
- **Create event**: Click on empty space in any calendar view → event dialog opens
  - Default: starts at current time, 1-hour duration
  - Can be created as all-day event by clicking in the all-day section
  - Default duration and time-definition method (start+duration vs start+end) configurable in settings
- **Edit event**: Select an event, press Enter or 'e' → edit dialog opens
  - Edit title, description, start/end time, duration, calendar, color, reminders
  - Event type toggles: Uncertain (wobbly edge), Background/Theme (transparent)
  - Recurrence rules with dynamic placeholders (see Repeating Events below)
- **Delete event**: Select event, press Delete or Backspace → moves to trash (recoverable)
- **Duplicate event**: Select event, press Ctrl+D → creates a copy with "(copy)" suffix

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
- **Recurrence**: Repeat daily/weekly/monthly/yearly with custom end conditions

### Repeating Events
- **Occurrence numbering**: Title can use `%d` placeholder (→ `1`, `2`, `3`, ...)
  - Example: "Lesson %d" → "Lesson 1", "Lesson 2", etc.
  - Occurs in title rendering; each recurrence instance has its index
- **Placeholders**: Also supports `{{%d + 2}}`, `{{week_number}}`, `{{yyyy}}`, `{{mm}}`, `{{day_name}}`, etc.
  - Example: "Week {{%d}} - {{day_name}}" → "Week 1 - Monday", "Week 2 - Tuesday", etc.
- **Dynamic forking**: "Apply changes from this occurrence onward" forks the series; `starting_index` adjusts numbering

### Event Actions (Right-Click Context Menu)
- **Duplicate event**: Create copy with auto-suffixed name
- **Copy to tomorrow**: Creates copy on next day (same time)
- **Copy to another date**: Opens date picker to copy to custom date
- **Save as template**: Saves event structure for reuse (data file: `templates.json`)
- **Delete**: Move to trash

---

## 🗓️ Calendar Management

### Multiple Calendars
- Create calendar hierarchies: "Health", "Health/Sport", "Health/Cooking", etc.
- Each calendar has:
  - Default color (events inherit if no explicit color set)
  - Default reminders (events inherit if no explicit reminder set)
  - Visibility toggle (hide entire subtree by toggling parent)
- **Path-based inheritance**: Toggling a group hides all child calendars

### Right-Click Actions (Day / Week)
- **Copy day to tomorrow**: Duplicate all events on this day
- **Copy day to another date**: Picker opens for target date
- **Save day as template**: Stores all events from this day
- (Week view: "Copy week to next week", etc.)

### Drag & Drop
- **Drag event**: Changes start and end time, preserving duration
  - Auto-scroll when dragging to edge of viewport (3-second delay configurable)
  - Press Esc during drag to cancel
- **Drag event edges** (PC only): Resize by dragging top/bottom edge
  - Top edge: alters start, keeps end time
  - Bottom edge: alters end, keeps start time
  - Edge-detection area configurable (depends on event height)

---

## 🎮 Navigation

### View Switching
| Shortcut | Action | Alternative |
|----------|--------|-------------|
| `d` | Day view | `view.day` |
| `3` | N-day view (default 3 days) | `view.nday` |
| `w` | Week view | `view.week` |
| `m` | Month view | `view.month` |

### Date Navigation
| Shortcut | Action | Description |
|----------|--------|-------------|
| `t` | Go to today | Jump to current date |
| `←` / `h` | Previous (view unit) | Go back by 1 day/week/month depending on view |
| `→` / `l` | Next (view unit) | Go forward by 1 day/week/month depending on view |
| `Shift+←` / `Shift+H` | Previous day | Always go back 1 calendar day |
| `Shift+→` / `Shift+L` | Next day | Always go forward 1 calendar day |

### Event Selection
| Shortcut | Action | Notes |
|----------|--------|-------|
| `↓` / `j` | Select next event | Cycles through all visible events |
| `↑` / `k` | Select previous event | Cycles backward |
| `Tab` | Next event (same day) | Stays on current day if multiple events |
| `Shift+Tab` | Previous event (same day) | Cycles on current day only |
| `Esc` | Deselect event | Clears selection |

---

## ✏️ Quick Event Editing

When an event is selected, modify it without opening the dialog:

| Shortcut | Action |
|----------|--------|
| `Shift+↑` | Move event 15 min earlier |
| `Shift+↓` | Move event 15 min later |
| (more quick-edit shortcuts configurable) |

**Step size**: Configurable in Settings (default 15 minutes)

---

## 🔍 Search & Find

### Search Events
| Shortcut | Action |
|----------|--------|
| `/` / `Ctrl+F` | Focus search panel in sidebar |
| `Ctrl+P` | Goto event (search with focus) |
| `Ctrl+Shift+F` | Search events (regex mode) |

**Search Panel Features:**
- **Fuzzy search** (ON by default) → type `mtng` finds "Meeting"
- **Regex search** (OFF by default, mutually exclusive with fuzzy)
- **Scope toggles** (case-insensitive):
  - `T`itle (ON)
  - `S`earch description (OFF)
  - `D`ate (OFF)
  - `C`alendar name (OFF)
  - Trash events (OFF)
- **Keyboard navigation**: ↑↓ arrows, Enter to jump to event
- **Sorting**: Closest to "now" at boundary; future soonest-first, past most-recent-first

**Search Scope Chord:**
| Shortcut | Action |
|----------|--------|
| `Ctrl+K` then `T` | Toggle Title scope |
| `Ctrl+K` then `S` | Toggle Description scope |
| `Ctrl+K` then `D` | Toggle Date scope |
| `Ctrl+K` then `C` | Toggle Calendar scope |

### Goto Date
| Shortcut | Action | Example |
|----------|--------|---------|
| `Ctrl+G` | Open goto-date mode | Type `:2026-04-20` → Enter |

Supports formats:
- `:YYYY-MM-DD`, `:YYYY/MM/DD`, `:YYYY.MM.DD`, `:YYYYMMDD`
- `:YYYY-Www-DayName` (ISO week format, e.g. `:2026-w16-Monday`)

---

## 🔄 Undo & Redo

| Shortcut | Action | Description |
|----------|--------|-------------|
| `Ctrl+Z` | Undo (hard) | Reverts data changes: create/update/delete events |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo | Reverses an undo |
| `Ctrl+U` | Soft undo | Undoes data changes + navigation + selection changes |
| `Ctrl+Shift+U` | Soft redo | Reverses a soft undo |

**Undo Features:**
- **Toast notification** after each undo/redo: `Undid 'Create Meeting' (3 undos left)`
- **Age prompt**: If undoing an action older than 2 minutes (configurable), shows confirmation dialog
- **Stack size**: Max 100 entries
- **Header buttons**: Undo (↩) and Redo (↪) in top bar (disabled when stack empty)
- **Persistent?** Optional: undo stack can persist to `undo_stack.json` across restarts (disabled by default)

---

## 🎨 UI & Display

### Sidebar Management
| Shortcut | Action |
|----------|--------|
| `b` | Toggle sidebar (collapse/expand or open/close on mobile) |

### Settings & Dialogs
| Shortcut | Action |
|----------|--------|
| `Ctrl+,` | Open Settings |
| `Shift+?` / `Ctrl+/` | Open Keyboard Shortcuts customization |
| (no default) | Open Trash (recoverable deleted events) |

**Settings Configurable:**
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
- Undo stack age prompt threshold
- Undo stack persistence
- All keyboard shortcuts (fully remappable)

### Refresh
| Shortcut | Action |
|----------|--------|
| `r` | Refresh view (reload from disk) |

**External Sync**: When file watcher detects external changes (e.g., via Syncthing), a notification bar appears ("External changes detected — Refresh"). User decides when to reload.

---

## 📋 Selection & Grouping

### Multi-Select (Experimental)
- Hold `Ctrl` + use arrow keys + press Space to add to selection
- Or `Ctrl+Click` individual events
- Right-click → "Group" (on PC) or "Group Items" button (on mobile)
- Right-click grouped event → "Ungroup"

### Grouped Events
- Move entire group at once (preserves internal structure)
- Duplicate, copy to tomorrow, save as template (same as single events)
- Ungroup to separate events back

| Shortcut | Action |
|----------|--------|
| `Ctrl+G` | Group selected events |
| `Ctrl+Shift+G` | Ungroup selected events |

---

## 🛠️ Advanced Features

### Command Palette
| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+P` | Open command palette |

**Features:**
- Fuzzy-searchable list of all available actions
- Enter to execute selected action
- ↑↓ arrows to navigate
- Useful for discovering actions and alternatives to keyboard shortcuts

### Movable & Resizable Dialogs
- Click and drag title bar to move any dialog (event editor, settings, shortcuts, etc.)
- Drag edges/corners to resize
- 🔄 button in title bar to reset position to default
- Settings → Debug → Reset all popup locations (resets all dialogs at once)

### Searchable GUIs
- Any dialog with a list (calendar chooser, event list, shortcuts) has a search box
- `Ctrl+F` focuses the search box
- Real-time filtering as you type
- Highlights matches
- Shows "No results" if nothing matches

### Workspaces
- Save current view state (view type, visible calendars, scroll position) as a "workspace"
- Switch between workspaces using fuzzy finder

| Shortcut | Action |
|----------|--------|
| `Ctrl+Alt+P` | Open saved workspaces (fuzzy-find) |

---

## 🗑️ Trash & Recovery

- **Soft delete**: Deleted events/calendars move to `deleted/` (recoverable)
- **Open trash**: View, search, and restore deleted events
- **Permanent delete**: Remove from trash permanently
- **Right-click on trash**: Also searchable with full scope support

---

## 📱 Mobile & Responsive

### Landscape Mode
- Full support for screen rotation (landscape layouts)

### Responsive Design
- Sidebar collapses to hamburger on narrow screens (≤768px)
- Touch-friendly event creation and editing
- Mobile gestures for event operations (click-and-hold for multi-select)

### Platform-Specific
- Desktop notifications (Linux: `notify-send`, macOS/Windows: native)
- Android: native notification integration via Capacitor

---

## ⚙️ Customization

### Fully Remappable Keyboard Shortcuts
- Open Shortcuts dialog (`Shift+?`)
- View all actions grouped by category
- Add/remove/reset keyboard combos for any action
- **Collision detection**: ⚠ badge if 2 actions share a shortcut
- **Undo shortcut changes**: `Ctrl+Z` within the shortcuts dialog

### Themes & Colors
- Dark theme by default (customizable)
- All colors via CSS custom properties
- Per-event color picker (with presets: recently used, common colors)
- Calendar default color inheritance

---

## 🔧 Advanced / Power-User Features

### Break Events (Duration Logic)
**Scenario**: "Study for 4 hours with a 30-minute break in the middle"

1. Create event "Study Session": start 10:00, duration 4 hours (ends 14:00)
2. Create break event "Lunch": 12:00–12:30, mark as `is_break: true`
3. **Result**: Study Session visually splits around break; total duration stays 4 hours, end time shifts to 14:30

**Constraint**: Only works for duration-defined events (start+duration or end+duration). Events defined by start+end (fixed boundaries) are unaffected.

### Event Definition Models
Each event is defined by exactly 2 of {start, end, duration}:
- **start + duration** (default): Knows when it starts and how long it lasts
- **start + end** (fixed): Knows exact start and end; duration calculated
- **end + duration**: Knows when it ends and how long it lasts

Useful for different scenarios:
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

## 📋 Manual Testing Checklist

### Event Creation & Editing
- [ ] Click empty space → event dialog opens with default time
- [ ] Click in all-day section → all-day checkbox pre-checked
- [ ] Edit event title, description, color
- [ ] Mark event as Uncertain → wobbly edge visible
- [ ] Mark event as Background → transparent with border
- [ ] Create recurring event with `%d` placeholder → instances numbered correctly
- [ ] Delete event → moves to trash (not destroyed)
- [ ] Recover from trash → event reappears
- [ ] Permanent delete → removed from trash

### Navigation
- [ ] `t` → jumps to today
- [ ] `←` / `→` → navigate by view unit
- [ ] `d`, `3`, `w`, `m` → switch between views
- [ ] `↓` / `↑` → cycle through events
- [ ] `Tab` / `Shift+Tab` → cycle events on same day

### Quick Edit
- [ ] Select event, press `Shift+↓` → event moves 15 min later
- [ ] Select all-day event, press `Shift+↓` → no change (all-day has no time)

### Undo/Redo
- [ ] Create event → `Ctrl+Z` → event removed
- [ ] `Ctrl+Y` → event restored
- [ ] Toast shows after each undo/redo
- [ ] Undo old action → confirmation dialog (if >2 min old)

### Search
- [ ] `/` → search panel opens
- [ ] Type "mt" with fuzzy → finds "Meeting"
- [ ] Scope toggles work (`Ctrl+K` then `T/S/D/C`)
- [ ] `Ctrl+P` → goto-event search
- [ ] `:2026-04-20` → jumps to that date

### Settings & Dialogs
- [ ] `Ctrl+,` → settings dialog opens
- [ ] Drag title bar → dialog moves
- [ ] 🔄 button → resets position
- [ ] `Shift+?` → shortcuts dialog
- [ ] Tab in event dialog cycles through all fields
- [ ] `Esc` closes modal

### Sync & Refresh
- [ ] External file change → notification appears
- [ ] Click "Refresh" → data reloads
- [ ] `r` key → force refresh

### Multi-Select & Grouping
- [ ] `Ctrl+Click` events → multi-select
- [ ] `Ctrl+G` on 2+ selected → groups them
- [ ] Drag grouped event → entire group moves
- [ ] `Ctrl+Shift+G` → ungroups

### Workspaces
- [ ] Set visible calendars + view type + date
- [ ] `Ctrl+Alt+P` → save workspace
- [ ] Switch views, calendars
- [ ] `Ctrl+Alt+P` → restore saved workspace

### Mobile (if applicable)
- [ ] Landscape rotation → UI reflows
- [ ] Sidebar collapses to hamburger ≤768px
- [ ] Touch event creation works
- [ ] Click-and-hold event → multi-select mode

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
