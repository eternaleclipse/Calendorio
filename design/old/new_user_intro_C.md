# Calendorio — Features & Keyboard Shortcuts

A power-user's local calendar app with full keyboard control and extensible architecture.

---

## Events

### Event Details

- Each event contains:
  - title
  - description
  - an option for repetition (more on that later)
  - duration (more on that in a bit)
  - which calendar it belongs to
  - color (can be inherited from calendar default)
  - reminders (can be inherited from calendar default)

- Event duration:
  - Events take a 2-of-3 approach. Each event is defined by exactly 2 of the following 3 properties:
    - start time
    - end time
    - duration

- time zones:
  - by default, no action should be taken. The system automatically detects the time zone, and all times follow that time zone.
  - however, each start-time and each end-time in each event can define their own time zones.
  - This is particularly helpful with flights, having one time-zone for the start-time, and another time-zone for the end-time.

### Special event types:

**All-day events**

- (technical note: internally they are stored as: start at 00:00 and end at 23:59)
- (technical note: when a non-all-day event is toggled to an all-day event, it's time-setting is internally stored, but ignored. So that if that event will be toggled back to a regular event, these time-settings will be applied again.)

**Break events**

- Main concept: "I wish to study for 4 hours, but spread some breaks around".
- This example can be implemented as a main event with "start time: something ; duration: 4 hours", and a few break-events in between. Those break events will *split* the main event, but will *keep it's total duration*.
- note: break events only work with duration-defined events (start+duration or end+duration). Fixed-boundary events (start+end) are not affected by break events.

**Uncertain events**

- Events marked as "uncertain" are visually indicated with a wobbly/wavy edge.

**Background/Theme events**

- Events marked as "background" or "theme" are visually transparent.
- Useful for marking holidays, phases of the moon, or other contextual information.

**Multi-day events**

- These are simply events that start and end on different days.
- They can either be displayed inline in the time grid, or show in the all-day row (configurable per event).

### Event Creation, Editing & Actions

- **Event Creation**:
  - **Press `space`**: defaults to the current time, and to the selected day.
  - **Click on empty space**: defaults to a start-time rounded to the nearest 15 minutes.
  - **Click on empty space in the all-day area**: defaults to an all-day event.
  - **Right-click on empty space** (in time grid):
    - New event here
    - New all-day event
  - New events inherit duration, color, and reminders from the selected calendar group's defaults. Changing the calendar group in the dialog updates these automatically — unless you've already manually edited them.
- **Event Editing**:
  - With an event selected, **press `Enter` or `e`**.
  - **Left click on an event**.
  - **Right click on an event → "Edit"**.
- **Event Quick Editing**:
  - With an event selected, **press `Shift+↑` or `Shift+↓`** to move it 15 minutes earlier/later (step size configurable in Settings).
  - With an event selected, **press `Ctrl+↑` or `Ctrl+↓`** to shrink/extend it by 15 minutes (using the same step size configuration).
  - **Drag and drop** to move an event.
  - **Drag edges** (PC only) to resize an event.
    - dragging the top edge changes the start time, keeping the end time fixed (thus extending/shrinking the duration).
    - dragging the bottom edge changes the end time, keeping the start time fixed (thus extending/shrinking the duration).
    - (technical note: the "edges" are different for events shorter-equal to half an hour, and events longer than half an hour).
  - **Press `esc`** in the middle of "drag and drop" or "drag edges" to immediately cancel the operation and snap back to the original time.
- **Event Actions**:
  - **Delete**: With an event selected, **press `Delete` or `Backspace`** → moves to trash (recoverable)
  - **Duplicate**: With an event selected, **press `Ctrl+D`**
  - **Duplicate to a later day**: With an event selected, **press `Ctrl+Shift+D`**
  - **Right-click context menu**:
    - Edit event
    - Duplicate event
    - Copy to tomorrow (same time)
    - Copy to another date (date picker ; keeps the same time)
    - Save as template (stored in `templates.json`)
    - Delete
- **Quick Event Copy**: **!not implemented yet!**
  - In addition to the "duplicate" and "copy" actions described above, an event can also be copied (imagine a clipboard).
    - this is via **pressing `Ctrl+c`** when the event is selected.
    - or via selecting **"copy event details"** in the right-click-menu after **right-clicking an event**
    - or via selecting **"copy event details"** in the 3-dots menu in the "edit event" menu
  - These events can be pasted via:
    - **right-click** an empty spot → **"paste event details here"** (this will paste all the settings, except for the start time, which will default to the clicked time)
    - **right-click** a day → **"paste event details here"**
    - **press `Ctrl+v`**, and the event will be pasted to the currently selected day.
  - For the "undo extension" (discussed below), there's a setting whether to track clipboard for the undo stack.

### Repeating Events

- **Recurrence**: Events can be repeated daily/weekly/monthly/yearly.
- **Stop condition**: Forever / After N occurrences / until a specific date.

- **Placeholders in title**: Recurring events can use placeholders in their title for dynamic values.
  - `{{week_number}}` → current week number (1–52)
  - `{{yyyy}}` → current year (e.g., 2024)
  - `{{yy}}` → current year (last two digits, e.g., 24)
  - `{{mm}}` → current month (01–12, always double-digit)
  - `{{m}}` → current month (1–12, no leading zero)
  - `{{dd}}` → current day of month (01–31, always double-digit)
  - `{{d}}` → current day of month (1–31, no leading zero)
  - `{{day_name}}` → full name of the day (e.g., Monday)
  - `{{day_short_name}}` → short name of the day (e.g., Mon)
- **Occurrence numbering**: `%d` placeholder can be used for occurrence index (1-based).
  - For example, "Lesson %d" → "Lesson 1", "Lesson 2", etc.
- **Occurrence number manipulation**: More complex expressions are supported for advanced numbering schemes.
  - `{{%d + 2}}`
  - `{{%d - 2}}`
  - `{{%d * 2}}`
  - `{{%d / 2}}`
  - `{{%d % 7}}`
  - even more advanced operations **!not implemented yet!**
    - multi-operations: `{{%d * 3 + 2}}`
    - brackets: `{{(%d + 3) % 7}}`
    - functions (of the above placeholders): `{{day_name_short((%d + 3) % 7)}}`

---

## Views

Currently supported views:

- **Day view**: 24-hour grid for a single day.
- **N-day view**: 24-hour grid for N consecutive days (default N=3, configurable in Settings).
- **Week view**: 7-day grid starting on configurable week start day,
- **Month view**: Calendar month grid with all events shown in each day cell.
  - month view can toggle "show all events" or "only show all-day events"

- create custom views **!not implemented yet!**
  - custom views are combinations of view-type (day / N-day / week / month) + calendar visibility settings (which calendars are shown/hidden)

- Views can be switched
  - via keyboard shortcuts (`d`, `3`, `w`, `m`).
  - via the sidebar.
  - via the "switch views menu" (defaults to `Ctrl+Alt+p`) **!not implemented yet!**
- The "switch views menu" is a fuzzy-searchable list of all available views. **!not implemented yet!**
  - It also shows the keyboard shortcut for each view.
  - It also has a "save current view as custom view" option, which saves the current view configuration as a new custom view.

### Actions (on views)

- right-clicking on a day brings a right-click menu:
  - "Copy day to tomorrow": duplicates all events on this day to the next day (same time)
  - "Copy day to another date": opens a date picker to select the target date for duplication
  - "Save day as template": saves all events from this day as a template in `templates.json`

- right-clicking on a week (in week view) brings a similar menu with options like "Copy week to next week", etc.

- technical note: there is some primitive implementation of "collision detection", if trying to copy a day/week to a target date that already has events. A warning toast appears, allowing the user to either "proceed anyway" (thus merging the copied events with the existing ones), or "cancel" (thus aborting the copy operation).
  - however, it's not perfect. Don't count on it.

---

## Calendar Management

**Local calendars**

- Create multiple calendars (e.g., "Personal", "Work", "Health")
- Each calendar has its own default values
  - color
  - event duration
  - reminder settings
- Calendars behave in a folder-like structure.
  - For example, you can have a parent calendar "Health", and child calendars "Health/Sport", "Health/Cooking", etc.
  - Toggling the visibility of the parent calendar "Health" will toggle the visibility of all its child calendars.
  - default values are inherited accordingly.
    - for example, an event under "Health/Sport" will try to use the event's color, unless that one's set to "inherit" (which is the default), thus inheriting the default color of "Health/Sport", which in turn will try to inherit from "Health", and finally fall back to the app default color if "Health" also has its color set to "inherit".

**External calendars** **!not implemented yet!**

Currently there is no external calendar support, but a gmail integration is in mind. Having both "read-only" and "read-write" modes.

---

## Navigation & Shortcuts

### View Navigation

All keyboard shortcuts are customizable.
The values presented below are only the default values.
Additionally, each action can be assigned with as many different shortcuts as you wish.
However, each keyboard-shortcut can only be assigned to one action at a time.

In general, `Tab`, `Enter`, `Esc` and the arrow keys are useful in most places.

---

Switch between views and move through time.

| Shortcut | Action |
|----------|--------|
| `d` | Day view |
| `3` | N-day view (default 3 days) |
| `w` | Week view |
| `m` | Month view |
| `t` | Go to today |
| `Ctrl+J` | Scroll view down |
| `Ctrl+K` | Scroll view up |

More shortcuts to navigate between days/weeks/months depending on the current view.
These shortcuts also auto-select the first event of the new day/week/month, if any.

| Shortcut | Action |
|----------|--------|
| `Shift+←` / `h` | Previous (view unit — day/N-days/week/month) |
| `Shift+→` / `l` | Next (view unit — day/N-days/week/month) |
| `←` / `Shift+H` | Previous day (also selects first event) |
| `→` / `Shift+L` | Next day (also selects first event) |

### Event Selection & Editing
Select, create, and modify events without the dialog.

| Shortcut | Action |
|----------|--------|
| `↓` / `j` | Select next event |
| `↑` / `k` | Select previous event |
| `Tab` | Next event (same day) |
| `Shift+Tab` | Previous event (same day) |
| `Esc` | Deselect event |
| `e` / `Enter` | Edit selected event |
| `Ctrl+D` | Duplicate event |
| `Ctrl+Shift+D` | Copy event to another date (opens date picker, then edit dialog) |
| `Delete` / `Backspace` | Delete event (moves to trash; next event auto-selected) |
| `Space` | Create event on current day, on current time |
| `Shift+↑` | Move event *step_size* earlier |
| `Shift+↓` | Move event *step_size* later |
| `Ctrl+↑` | Shrink event by *step_size* (shrinks end time) |
| `Ctrl+↓` | Extend event by *step_size* (extends end time) |

*Step size*: Configurable in Settings (default 15 minutes)

### Display & Sidebar
| Shortcut | Action |
|----------|--------|
| `b` | Toggle sidebar |
| `r` | Refresh view (reload from disk) |

---

## 🔍 Search & Navigation

### Finding Events
Search for events by title, description, date, or calendar.

| Shortcut | Action |
|----------|--------|
| `/` / `Ctrl+F` / `Ctrl+P` | Focus search panel |
| `Ctrl+Shift+F` | Search events (regex mode) |

**Search Features:**
- Fuzzy search (ON by default) → type `mtng` finds "Meeting"
- Regex search (OFF by default, mutually exclusive with fuzzy)
- Keyboard navigation: ↑↓ arrows, Enter to jump
- Sorting: Closest to "now"; future soonest-first, past most-recent-first

**Scope toggles** (default: Title only):
- `Title` — event titles
- `Description` — event descriptions
- `Date` — event dates
- `Calendar` — calendar names
- Trash events — include deleted events

Toggle scopes with chord shortcuts:
| Shortcut | Action |
|----------|--------|
| `Ctrl+K` then `T` | Toggle Title scope |
| `Ctrl+K` then `S` | Toggle Description scope |
| `Ctrl+K` then `D` | Toggle Date scope |
| `Ctrl+K` then `C` | Toggle Calendar scope |

### Jump to Date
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

*Hard undo*: only acts on creation, deletion, editing, moving, and resizing of events.
*Soft undo*: also includes navigation actions and event selection/deselection.

- There are also buttons in the header for hard Undo (↩) and Redo (↪).

**Features:**
- A notification after each undo/redo of what was undone/redone
- A prompt for "are you sure you wish to undo [this] from [this long ago]?" for undoing actions older than a configurable threshold (default 2 minutes)
- Max 100 entries
- Optional setting: persistently store `undo_stack.json` across restarts.

---

## 📋 Selection & Grouping

Select multiple events and group them for bulk operations.

**Multi-Select:**
- Hold `Ctrl` + use arrow keys + press Space to add to selection
- Or `Ctrl+Click` individual events
- Right-click → "Group" (on PC) or "Group Items" button (on mobile)

**Group Operations:**
- Move entire group at once (preserves internal structure)
- Duplicate, copy to tomorrow, save as template
- Right-click grouped event → "Ungroup"

| Shortcut | Action |
|----------|--------|
| `Ctrl+G` | Group selected events |
| `Ctrl+Shift+G` | Ungroup selected events |

---

## 🛠️ Advanced Features

### Command Palette
**Shortcut:** `Ctrl+Shift+P`

A fuzzy-searchable list of all available actions. Useful for discovering actions and alternatives. Navigate with ↑↓ arrows, execute with Enter.

### Dialog Management
All popups are:
- **Movable**: Click and drag title bar to move
- **Resizable**: Drag edges/corners to resize
- **Resettable**: 🔄 button resets to default position **!not implemented yet!**
- **Searchable**: Any dialog with a list has `Ctrl+F` search with real-time filtering **!not implemented yet!**

Reset all popup locations in Settings → Debug.

### Workspaces **!not implemented yet!**

**Shortcut:** `Ctrl+Alt+P` **!not implemented yet!**

Save and restore view state (view type, visible calendars, scroll position). Switch between workspaces with fuzzy-find. **!not implemented yet!**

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
- **Time & Date**: Week start day, time format (12h/24h), date order/separator, day start hour
- **Views**: Default view, save last view on startup, save last date on startup
- **Events**: Quick-edit step size, default event duration, confirm before delete, show timezone selector in event dialog
- **Duplicates**: Add "(copy)" suffix on duplicate
- **Breaks**: Display as title or time-only per segment
- **Undo**: Stack age prompt threshold, persistence across restarts
- **Logging**: Log level and log directory (see Logging section below)
- **Extensions**: View all loaded extensions (name and status)

### Keyboard Shortcuts
**Shortcut:** `Shift+?`

Customize all keyboard bindings:
- View all actions grouped by category
- Add/remove/reset keyboard combos for any action
- Collision detection: ⚠ badge if 2 actions share a shortcut
- Undo shortcut changes with `Ctrl+Z`
- Shortcuts saved to `keyboard_shortcuts.json`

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
- **Built-in extensions**: undo/redo, command palette, search panel, refresh watcher, event modifiers, location_link, recurring_split, reminders
- **User extensions**: Can add custom extensions by editing `extensions.json` in data directory
- Extension API: bus events, action registration, DOM manipulation, storage hooks, logging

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

## 📍 Location and Web Links

Every event can include:
- **Location** — A text field for the event location (e.g., "Conference Room 3A", "1600 Pennsylvania Ave", or even coordinates)
- **Web Link** — A URL field for meeting links, event websites, or related resources (e.g., Zoom, Google Meet, ticketing)

These fields are stored with the event and can be opened/shared from the event details.

---

## 🔔 Reminders

Set reminders for your events at various intervals before they start:
- **Minutes before** — 15, 30, 45 minutes, etc.
- **Hours before** — 1, 2, 4 hours, etc.
- **Days before** — 1, 2, 7 days, etc.
- **Weeks before** — 1, 2, 4 weeks, etc.
- **At time of event** — Notify exactly when the event starts

**Features:**
- Add multiple reminders to a single event
- Inherit reminders from your calendar's defaults, or set custom reminders per event
- Reminders fire as OS notifications (desktop notifications on Linux, native on other platforms)
- Later reminders replace earlier ones, so multiple reminders appear as a single notification

---

## 🔄 Recurring Events — Splitting & Occurrences

When you right-click on a specific occurrence of a recurring event, you can:

1. **Delete this occurrence** — Remove just this one event, keeping the rest of the series
2. **Split: this event stands alone** — Separate this occurrence into a standalone (non-recurring) event
3. **Split from here forward** — Split the series in two at this point: the original stops before this date, a new series starts here

**Keyboard + Mouse UX:**
- When you select a recurring event, **all occurrences highlight together** and quick-edits (Shift+↑↓) shift **all of them**
- Right-click (or Menu key) on a **specific occurrence** to see split options for just that one
- All split operations are undoable with **Ctrl+Z**

---

## 📅 Calendar Organization

Your first calendar is created in a **"Local"** group, preparing the app for future external calendars (Gmail, Outlook, etc.).
You can organize events under "Local" or create sub-calendars like "Local/Work", "Local/Personal", etc.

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
