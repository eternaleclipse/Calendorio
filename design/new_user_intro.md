# Calendorio — Features & Keyboard Shortcuts

A power-user's local calendar app with full keyboard control and extensible architecture.

---

## Philosophy

1. A **local** calendar. Everything is stored in your computer/phone.
  - (persoanlly, I add `dropbox`/`syncthing` to keep the calendar synced between by phone and computer)
2. **Keyboard-shortcuts** in mind. Everything can (and, may I add, should) be done with the keyboard alone.
3. **Extensible**. A rich extensions API. A signification portion of the functionality is implemented as extensions.
4. **2-of-3**. Each event is defined by 2 out of [start time, end time, duration].
5. **Maximum user control**. If a behavior can reasonably vary between users, it's a setting. Sensible defaults, but your preference is sovereign.


### Keyboard Shortcuts

**Show all shortcut:** `Shift+?` / `Ctrl+/`

- Every action can be mapped to a keyboard shortcut.
- Multiple different keyboard shortcuts can be mapped to the same action. Add as many different shortcuts as you want!

### 2-of-3

Defining events via picking 2 out of the 3 options grants great flexibility.

- **start + end**: That's what's common in most other calendars. Great, for example, for meetings (e.g. from 14:00 to 15:00).
- **start + duration**: That's the **default** here.
- **end + duration**: For example: .

Both "start + duration" and "end + duration" allow for adding **break events**.
2 examples:

- "Deadline at 5pm; work takes 2 hours"
- "Study from 09:00 for 4 hours"

In both cases, adding a "break" event (say, for half an hour, somewhere in the middle), will automatically "split" the event, keeping its duration, only adding a "hole" in the middle (for the break). Thus, preserving the requested duration.
The anchor point stays fixed: for start+duration the start stays put and the visual end extends later; for end+duration the end stays put and the visual start extends earlier.

## Events

### Event Details

- Each event contains:
  - title
  - description
  - an option for repetition (more on that later)
  - duration (more on that in a bit)
  - which calendar it belongs to
  - color (can be inherited from calendar default)
  - font color (can be inherited from calendar default; defaults to auto-contrast from background)
  - reminders (can be inherited from calendar default)
  - Location
  - Web Link
  - reminders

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

All four marks below can be toggled with keyboard shortcuts (`Alt+A`, `Alt+B`, `Alt+U`, `Alt+T`) — both when an event is selected **and** inside the event edit dialog.

**All-day events**

- (technical note: internally they are stored as: start at 00:00 and end at 23:59)
- (technical note: when a non-all-day event is toggled to an all-day event, it's time-setting is internally stored, but ignored. So that if that event will be toggled back to a regular event, these time-settings will be applied again.)

**Break events**

- Main concept: "I wish to study for 4 hours, but spread some breaks around".
- This example can be implemented as a main event with "start time: something ; duration: 4 hours", and a few break-events in between. Those break events will *split* the main event, but will *keep it's total duration*.
- The anchor point (the stored time) stays fixed. Breaks push the *computed* boundary: visual end extends later for start+duration; visual start extends earlier for end+duration.
- note: break events only work with duration-defined events (start+duration or end+duration). Fixed-boundary events (start+end) are not affected by break events.

**Description indicator**

- Events with a non-empty description show a small indicator in the top corner (opposite the title). Configurable style in Settings → Display: corner fold (default), dot, lines, or hidden.

**Uncertain events**

- Events marked as "uncertain" are visually indicated with a wobbly/wavy edge.

**Background/Theme events**

- Events marked as "background" or "theme" are visually transparent.
- Useful for marking holidays, phases of the moon, or other contextual information.

**Goal events**

- Mark any event as a "goal" (event dialog → "Is goal", or `Alt+G` while editing). A checkbox appears on the event block; ticking it marks that occurrence complete and strikes through the title.
- For repeating events, each occurrence is its own checkbox — tick Wednesday's run without affecting Thursday's.
- Calendars can default to goals: edit a calendar and check "New events default to goal", and any new event created in it starts as a goal.
- Right-click a goal event for "Mark / Mark incomplete"; `Alt+G` does the same on the selected event(s) in the main view. `Ctrl+Z` undoes a mark.
- Animation style is configurable (off / subtle / celebratory). Three search scopes — Goal / Completed / Uncompleted — narrow results to matching events.

**Multi-day events**

- These are simply events that start and end on different days.
- They can either be displayed inline in the time grid, or show in the all-day row (configurable per event).
- Optional day index suffix: when enabled in Settings, multi-day events show "(day X/Y)" after the title (e.g., "Conference (day 2/3)").
  - Separate toggles for the all-day section and the regular time-grid section.

### Event Creation, Editing & Actions

- **Event Creation**:
  - **Press `space`**: defaults to the current time, and to the selected day.
  - **Click on empty space**: defaults to a start-time rounded to the nearest snap grid (configurable in Settings, default 15 minutes).
  - **Click and drag on empty space**: drag to select a time range; a preview rectangle follows the pointer. On release, the event dialog opens with both start and duration pre-filled. Times snap to the same grid as clicking. Works in day, N-day, and week views. Press `Esc` to cancel mid-drag.
  - **Click on empty space in the all-day area**: defaults to an all-day event.
  - **Right-click on empty space** (in time grid):
    - New event here
    - New all-day event
  - New events default to the defined-by mode set in Settings (default: start+duration). They also inherit duration, color, and reminders from the selected calendar's defaults. Changing the calendar in the dialog updates these automatically — unless you've already manually edited them.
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
  - **Duplicate**: With an event selected, **press `Ctrl+D`** (appends a configurable suffix, default "(copy)" — both the toggle and suffix text are in Settings)
  - **Duplicate to a later day**: With an event selected, **press `Ctrl+Shift+D`**
  - **Right-click context menu**:
    - Edit event
    - Group / Ungroup (when applicable)
    - Duplicate event
    - Copy to... → sub-menu: Today, Tomorrow, Selected day, Choose date, active storage tab, Storage tab... → nested sub-menu
    - Move to... → same structure as Copy to
    - Copy event details (clipboard), Paste event details (when clipboard has data)
    - Save as template (stored in `templates.json`)
    - Delete
- **Event Clipboard**:
  - An internal clipboard for events. Copy an event's details, paste it somewhere else. All event properties are preserved except the ID (paste creates a new event) and recurrence (paste creates a single instance).
  - **Copy**: **`Ctrl+C`** when event is selected, or "Copy event details" in right-click menu or the edit dialog's ⋮ menu.
  - **Cut**: **`Ctrl+X`** — copies the event details to clipboard and deletes the selected event(s).
  - **Paste**: **`Ctrl+V`** pastes to the currently selected day (at current clock time, snapped to grid), or right-click an empty slot → "Paste event details here" (pastes at clicked time), or right-click a day → "Paste event details here".
  - **Copy calendar + color**: **`Ctrl+Shift+C`** copies the event's calendar assignment and color. **`Ctrl+Shift+V`** pastes both onto selected event(s). **`Ctrl+Shift+X`** copies and resets to default calendar and inherited color.
  - **Mouse shortcuts**: **Shift+right-click** an event to copy its calendar and color, **Shift+left-click** an event to paste them onto it. **Shift+right-click** empty space to clear the calendar clipboard.
  - **Source indicator**: while Shift is held, the source event (last copied from) is highlighted with a green ring. If the source event is not in view or was deleted, nothing is shown.
  - Trashed events in search also have "Copy event details" in right-click menu.
  - Setting: `clipboard_in_undo_stack` (default OFF) — whether paste operations appear in the undo stack.
- **Move operations**: every "Copy to..." operation also has a "Move to..." counterpart that shifts events in place instead of duplicating them (right-click menus for events, days, and weeks). Single event: **`event.move-to-date`** action (no default shortcut).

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
  - When a recurrence is split ("from here forward"), the new series preserves the original numbering via `starting_index`. This field appears in the event dialog only for split series, allowing you to adjust it.
- **Occurrence number manipulation**: More complex expressions are supported for advanced numbering schemes.
  - `{{%d + 2}}`, `{{%d - 2}}`, `{{%d * 2}}`, `{{%d / 2}}`, `{{%d % 7}}`
  - Multi-operations: `{{%d * 3 + 2}}` (standard math precedence)
  - Brackets: `{{(%d + 3) % 7}}`
  - **Function calls** (every named placeholder also works as a function with smart modulus):
    - `{{day_name(expr)}}` → full weekday name (0=Monday, auto mod 7)
    - `{{day_name_short(expr)}}` → short weekday name (0=Mon, auto mod 7)
    - `{{month_name(expr)}}` → full month name (0=January, auto mod 12)
    - `{{month_name_short(expr)}}` → short month name (0=Jan, auto mod 12)
    - `{{yyyy(expr)}}`, `{{yy(expr)}}` → year / 2-digit year (yy: auto mod 100)
    - `{{mm(expr)}}`, `{{m(expr)}}` → zero-padded / plain month (1-based, auto mod 12)
    - `{{dd(expr)}}`, `{{d(expr)}}` → zero-padded / plain day (1-based, auto mod 31)
    - `{{week_number(expr)}}` → plain integer
    - Example: `"{{day_name_short((%d + 3) % 7)}}"` cycles through short day names
    - Example: `"{{yyyy(2026 + %d)}}"` → "2027", "2028", ...

- right-clicking on a particular event from a recurrent event:
  - "delete this occurence"
  - "split: this event stands alone"
  - "split: from here forward"

---

## Views

Currently supported views:

- **Day view**: 24-hour grid for a single day.
- **N-day view**: 24-hour grid for N consecutive days (default N=5 on wide screens, 3 on narrow; configurable in Settings). Navigation mode configurable: "scroll" (window shifts by 1 day on each arrow press) or "fixed" (arrows move within the window, jump at edges — windows anchored on today). In fixed mode, `Alt+Shift+←/→` shifts the block alignment by 1 day (session-only, resets on restart). When shifted, the corner label shows the offset (e.g., "5d (+2)") — click it to reset.
- **Week view**: 7-day grid starting on configurable week start day. `Alt+Shift+←/→` shifts the week start by 1 day (session-only, resets on restart). When shifted, the corner label shows the offset (e.g., "W16 (+1)") — click it to reset.
- **Month view**: Calendar month grid with all events shown in each day cell.
  - month view can toggle "show all events" or "only show all-day events"

- **Custom views**: save a view type + calendar visibility as a named view. Restore it later with one action.
  - Each custom view stores: view type (day/N-day/week/month), N-day count (if applicable), and which calendars are visible/hidden.
  - Save via the ☆ star button in the header or via the view switcher.

- Views can be switched
  - via keyboard shortcuts (`d`, `3`, `w`, `m`).
  - via the sidebar.
  - via the **view switcher** (`Ctrl+Alt+P`): a fuzzy-searchable list of all default and saved views.
    - Shows keyboard shortcuts for default views.
    - Includes a "Save current as custom view" option at the bottom.
    - Applying a saved view restores both the view type and calendar visibility.

### Actions (on views)

- right-clicking on a day brings a right-click menu:
  - "Copy day to tomorrow": duplicates all events on this day to the next day (same time)
  - "Copy day to another date": opens a date picker to select the target date for duplication
  - "Save day as template": saves all events from this day as a template in `templates.json`

- right-clicking on a week (in week view) brings a similar menu with options like "Copy week to next week", etc.

- technical note: there is some primitive implementation of "collision detection", if trying to copy a day/week to a target date that already has events with the same title: a dialog appears with three choices: **Keep new** (overwrite existing), **Keep old** (skip the copy), or **Keep both** (add alongside existing). An optional "remember for this copy" checkbox applies the same choice to all remaining conflicts in the same operation.
  - however, it's not perfect. Don't count on it.

---

## Calendar Management

**Local calendars**

- Create multiple calendars (e.g., "Personal", "Work", "Health"). New calendars are created under the root "Local" calendar by default. Also available via the **`calendar.create`** action (no default shortcut — assign one in the shortcuts dialog, or use the command palette).
- Each calendar has its own default values (inherited from parent calendars if not set)
  - color
  - font color (default: "Auto" — calculated from background for readability)
  - event duration (default: 60 min, set on the root "Local" calendar)
  - reminder settings
- Calendars behave in a folder-like structure.
  - For example, you can have a parent calendar "Health", and child calendars "Health/Sport", "Health/Cooking", etc.
  - Toggling the visibility of the parent calendar "Health" will toggle the visibility of all its child calendars.
  - If you create or copy events into a hidden calendar, a toast notification shows how many events were added to hidden calendars.
  - default values are inherited accordingly.
    - for example, an event under "Health/Sport" will try to use the event's color, unless that one's set to "inherit" (which is the default), thus inheriting the default color of "Health/Sport", which in turn will try to inherit from "Health", and finally fall back to the app default color if "Health" also has its color set to "inherit".

- **Reordering calendars**: Calendars can be reordered within their sibling group (roots among roots, children among siblings under the same parent).
  - **Drag and drop**: Click and drag a calendar to a new position. A visual indicator shows where it will be placed.
  - **Keyboard**: Highlight a calendar with arrow keys, then **Shift+Arrow Up/Down** to move it up or down.
  - **Alphabetical sort**: The **"Abc"** button in the calendar panel header sorts all calendars alphabetically. Case sensitivity is controlled by the `calendar_sort_case_sensitive` setting (default: case-insensitive).
  - Also available via actions: **`calendar.move-up`**, **`calendar.move-down`**, **`calendar.sort-alpha`** (no default shortcuts — assign in the shortcuts dialog, or use the command palette).

- **Sidebar keyboard access**: The calendar list is fully keyboard-navigable. A filter input is always present above the list.
  - **`calendar.focus-filter`** action (no default shortcut) focuses the filter input. Arrow down from there enters the list.
  - **`calendar.toggle-focus`** action (no default shortcut) toggles focus between the calendar list and the main view. When entering, highlights the first calendar; when leaving, returns to the main view.
  - **Arrow keys** navigate the list. At the top boundary, focus returns to the filter (boundaryExit).
  - **Enter** on a highlighted calendar opens the edit dialog. Closing the dialog returns focus to the list.
  - **Space** on a highlighted calendar toggles its visibility. Focus stays on that calendar.
  - **Shift+Arrow Up/Down** on a highlighted calendar moves it up or down in the list (reorder).
  - **Escape** clears filter text, clears highlight, and blurs the panel.
  - Typing in the filter clears the highlight (so Space types normally); arrow down re-enters the filtered list.

**External calendars** **!not implemented yet!**

Currently there is no external calendar support, but a gmail integration is in mind. Having both "read-only" and "read-write" modes.

### iCal Import/Export

Calendorio supports the iCalendar (.ics) standard for exchanging events with other apps (Google Calendar, Apple Calendar, Outlook, etc.).

**Import:**
- Drag-and-drop an `.ics` file onto the calendar area
- Or use the command palette → "Import .ics file" (opens file picker)
- A confirmation prompt shows how many events will be imported (can be disabled in Settings → Extensions → iCal Import/Export)
- Choose which calendar to import into — or create a new calendar on the spot
- Conflict handling: if an imported event matches an existing one (same title + start time), you're asked to keep new / keep old / keep both
- All imported events are added as a single undoable action

**Export:**
- Right-click an event → "Export to .ics", or right-click a day → "Export day to .ics"
- Command palette → "Export selected events to .ics" or "Export all events to .ics"
- Search panel → "Export Results to .ics" button (appears when search results exist)

Supported iCal fields: title, description, start/end times, duration, recurrence rules, location, URL, reminders.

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
| `Ctrl+Alt+P` | Open view switcher (fuzzy-search views) |
| `t` | Goto today |
| `Ctrl+J` | Scroll view down |
| `Ctrl+K` | Scroll view up |

More shortcuts to navigate between days/weeks/months depending on the current view.
These shortcuts also auto-select an event on the new day/week/month, if any (configurable in Settings, default ON).
Day navigation (`←`/`→`) picks the event whose start time is closest to the currently selected event — so navigation feels fluid rather than jumping to the start of day. When no event is selected, falls back to first event (or "now"-anchored on today).

| Shortcut | Action |
|----------|--------|
| `Ctrl+←` / `Ctrl+H` | Previous (view unit — day/N-days/week/month; also selects first event) |
| `Ctrl+→` / `Ctrl+L` | Next (view unit — day/N-days/week/month; also selects first event) |
| `←` / `h` | Previous day (selects nearest event by start time) |
| `→` / `l` | Next day (selects nearest event by start time) |
| `Alt+Shift+←` / `Alt+Shift+H` | Shift view back 1 day (N-day fixed: shifts block; week: shifts start; session-only) |
| `Alt+Shift+→` / `Alt+Shift+L` | Shift view forward 1 day (N-day fixed: shifts block; week: shifts start; session-only) |

### Event Selection & Editing
Select, create, and modify events without the dialog.

| Shortcut | Action |
|----------|--------|
| `↓` / `j` | Select next event |
| `↑` / `k` | Select previous event |
| `Tab` | Next event (same day; wraps around, configurable in Settings) |
| `Shift+Tab` | Previous event (same day; wraps around, configurable in Settings) |
| `Esc` | Deselect event |
| `e` / `Enter` | Edit selected event |
| `Ctrl+D` | Duplicate event |
| `Ctrl+Shift+D` | Copy selected event to another date (opens date picker, then edit dialog) |
| `Delete` / `Backspace` | Delete event (moves to trash; auto-selects per `after_delete_select` setting) |
| `c` / `n` / `Space` | Create event on the selected day |
| `Shift+c` / `Shift+n` / `Shift+Space` | Create event today |
| `p` | Create event right after the selected event (break-aware: uses visual end) |
| `Shift+p` | Create event right before the selected event (break-aware: uses visual start) |
| `Ctrl+P` | Create event from selected event's end to now (break-aware; snapped to its own grid, default 5 min; error if now is earlier) |
| `Shift+↑` | Move event *step_size* earlier |
| `Shift+↓` | Move event *step_size* later |
| `Ctrl+↑` | Shrink event by *step_size* (shrinks end time) |
| `Ctrl+↓` | Extend event by *step_size* (extends end time) |
| `Ctrl+Shift+↑` | Extend start time by *step_size* (moves start earlier) |
| `Ctrl+Shift+↓` | Shrink start time by *step_size* (moves start later) |
| `Alt+B` | Toggle break event |
| `Alt+U` | Toggle uncertain / maybe |
| `Alt+T` | Toggle background / theme |
| `Alt+A` | Toggle all-day event |
| `Shift+←` / `Shift+H` | Move event to previous day |
| `Shift+→` / `Shift+L` | Move event to next day |
| `Ctrl+Shift+←` / `Ctrl+Shift+H` | Move event back by period (week or view unit, configurable) |
| `Ctrl+Shift+→` / `Ctrl+Shift+L` | Move event forward by period (week or view unit, configurable) |

- (technical note: pressing ↓/j on the last event in the current view auto-jumps to the next event — the view navigates to that event's day/week/month. Same for ↑/k on the first event.)
  - This behavior is controlled by "At view boundary" in Settings: jump to next/previous period (default), stop, or wrap to the other end of the current view.
- When no event is selected and today is in the current view, the first keypress lands near "now" — ↓ anchors to the first event after the current time and ↑ to the last event before it. This applies to all navigation: Arrow keys, Tab, multi-selection (Alt+Arrow), and auto-select on day/view navigation.

*Step size*: Configurable in Settings (default 15 minutes)

### Storage Area
A persistent "parking lot" — a day-column on the right side that is not bound to any date. Stash events during planning, move them to real days when ready.

| Shortcut | Action |
|----------|--------|
| `s` | Toggle storage panel |
| `Shift+S` | Toggle focus between storage and main view |
| `Ctrl+Shift+S` | Move selected event to/from storage (restores to selected day) |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Cycle storage tabs (global — works from anywhere, no focus shift) |
| `Ctrl+←` / `Ctrl+→` | Switch storage tabs (when storage is focused) |
| `Shift+←` / `Shift+→` | Move selected event between tabs (when storage is focused) |

- Events keep their time-of-day in storage. Shift+↑/↓ and Ctrl+↑/↓ work normally.
- Drag events between the calendar and storage panel.
- Ctrl+Z undoes every storage operation.
- Search: toggle the **Storage** scope (Ctrl+B, O) to include storage events in results.

**Storage Tabs:**
- The storage panel supports multiple named tabs — use them for different planning contexts (e.g., "Study Day", "Work + Workout", "Todo").
- Click the **+** button to add a new tab. Right-click a tab to rename or delete it.
- Switch tabs by clicking, `Ctrl+Tab`/`Ctrl+Shift+Tab` from anywhere (cycles without moving focus), or `Ctrl+←`/`Ctrl+→` when the storage panel is focused.
- Each tab is independent — events, counts, and "Clear" all apply to the active tab only.
- Tab state is persisted across restarts.

**Storage Right-Click Menu:**
- Right-click the storage panel header (or a tab) to copy/move all events in that tab:
  - Copy/Move to selected day (the day currently viewed in the main calendar)
  - Copy/Move to day after selected
  - Copy/Move to Another Date (opens date picker)
  - Copy/Move to Tab (opens tab picker with "New tab" option — only shown when 2+ tabs exist)
- Right-click a storage event for single-event "Copy to Tab" / "Move to Tab" submenus (lists other tabs directly).
- Right-click a main-view event for "Copy to Storage" / "Move to Storage" submenus (lists storage tabs).
- Right-click a day header for "Copy day to Storage" / "Move day to Storage" submenus.
- The tab picker always includes a "+ New tab" option to create a tab on the fly.
- Conflict checking applies when the target already has events with the same title.

### Compact Event Display

At low zoom levels, short events may not have enough vertical space for both title and time. The app adapts automatically through three stages:

1. **Normal** (block height >= 32px): standard padding, title + time on separate lines.
2. **Compact** (28–31px): tighter padding, title + time still both visible.
3. **Compact + hidden time** (< 28px): tighter padding, title only — time range is hidden (still visible in the hover tooltip). When such an event is keyboard-selected, a **detail tooltip** appears beside the block showing the full title and time range. Configurable in Settings → Extensions → Detail Tooltip (default ON).

Below 16px (micro mode), the font shrinks further for minimal-height events.

Break events use a lower minimum height (4px) to avoid overlapping adjacent segments.

### Display & Sidebar
| Shortcut | Action |
|----------|--------|
| `b` | Toggle sidebar |
| `r` | Refresh view (reload from disk) |
| `+` (numpad) | Zoom in (increase hour height) |
| `-` (numpad) | Zoom out (decrease hour height) |
| `*` (numpad) | Reset zoom to default |
| `Ctrl+Scroll` | Zoom in/out (mouse wheel) |

---

## 🔍 Search & Navigation

### Finding Events
Search for events by title, description, date, or calendar.

| Shortcut | Action |
|----------|--------|
| `/` / `Ctrl+F` | Focus search panel |
| `Ctrl+Shift+F` | Search events (regex mode) |

**Search Features:**
- Three search modes (mutually exclusive, exactly one always active):
  - **Fuzzy** (`~`, default) → type `mtng` finds "Meeting"
  - **Exact** (`=`) → plain substring match
  - **Regex** (`.*`) → regular expression
- Date range filter: toggle between all events and "today ± N days" (default 7, adjustable with ↑/↓ when focused; grayed out when off). Recurring events are expanded per-occurrence by default (configurable to base-event-only in Settings)
- Hidden calendars: included in search by default (configurable). Results from hidden calendars are dimmed but fully interactive
- Keyboard navigation: ↑↓ arrows to browse results, Enter to edit
- Navigating results selects the event in the view — the view auto-jumps to show it, and all event shortcuts (edit, delete, quick-edit, etc.) apply to the highlighted result
- Right-click or press `Menu` on a search result to open the context menu at the result's position
- Sorting: Closest to "now"; future soonest-first, past most-recent-first

**Scope toggles** (default: Title and Description):
- `Title` — event titles
- `Description` — event descriptions
- `Date` — event dates
- `Calendar` — calendar names
- Trash events — include deleted events

Toggle scopes with shortcuts (when search panel is focused):
| Shortcut | Action |
|----------|--------|
| `Alt+T` | Toggle Title scope |
| `Alt+S` | Toggle Description scope |
| `Alt+D` | Toggle Date scope |
| `Alt+C` | Toggle Calendar scope |
| `Alt+R` | Toggle Trash scope (include deleted events) |

Trash results in search have their own right-click menu with "Restore" and "Permanently Delete".

Date range filter shortcuts:
| Shortcut | Action |
|----------|--------|
| *(none)* | Toggle date range filter (all events / today ± N) |
| `Alt+]` | Increase date range by 1 day (auto-enables filter) |
| `Alt+[` | Decrease date range by 1 day (auto-enables filter) |

### Jump to Date
| Shortcut | Action |
|----------|--------|
| `Ctrl+G` | Open goto-date mode |

Uses the date format from Settings (date order + separator). Partial dates supported:
- `:19` → 19th of this month
- `:19/04` or `:04/19` → day+month (order follows settings), current year
- `:19/04/2026` → full date (order follows settings)
- `:19042026` → same, no separator (2/4/8 digits)
- `:2026-W16-Tue` → ISO week format
- `:today`, `:tomorrow`, `:yesterday` → relative dates
- `:sun`, `:monday` → next occurrence of that weekday (fuzzy prefix match)
- `:next thu`, `:prev wednesday` → next/previous occurrence of a weekday

---

## 🔄 Undo & Redo

| Shortcut | Action |
|----------|--------|
| `Ctrl+Z` | Undo (hard) |
| `Ctrl+Y` / `Ctrl+Shift+Z` | Redo |
| `Ctrl+U` | Soft undo (includes navigation & selection) |
| `Ctrl+Shift+U` | Soft redo **!not implemented yet!** |

*Hard undo*: acts on creation, deletion, editing, moving, and resizing of events, as well as calendar operations (delete, edit, visibility toggle).
*Soft undo*: also includes navigation actions and event selection/deselection.

- There are also buttons in the header for hard Undo (↩) and Redo (↪).

**Features:**
- A notification after each undo/redo of what was undone/redone
- A prompt for "are you sure you wish to undo [this] from [this long ago]?" for undoing actions older than a configurable threshold (default 5 minutes)
- Max undo stack size configurable in Settings (default 10,000)
- Undo restores the view and date where the change was made — switch to month view, Ctrl+Z, and it returns to the view you were in
- Optional setting: persistently store `undo_stack.json` across restarts.

---

## 📋 Selection & Grouping

Select multiple events and group them for bulk operations.

**Multi-Select:**
- `Ctrl+Click` individual events to toggle them in/out
- `Alt+↓`/`Alt+↑` to hover over events without changing selection
- `Alt+Space` to toggle the hovered event into/out of selection
- `Alt+Shift+↓`/`Alt+Shift+↑` to extend selection to next/previous event
- `Ctrl+Enter` (in search) to select all search results
- Right-click a multi-selected event for bulk menu (Mass Edit, Duplicate All, Delete All)

**All operations are multi-selection-aware:** when multiple events are selected, existing shortcuts (move, resize, delete, duplicate, toggle flags, drag) apply to ALL selected events at once. Undo reverses the entire batch.

**Group Operations:**
- `g` to group selected events (linked via `group_event_id`)
- Move/drag a grouped event and all siblings move together. Quick-edit shortcuts (`Shift+↑/↓`, `Ctrl+←/→`, `Ctrl+Shift+←/→`) also move the group.
- Visual indicator: grouped events show a small ◆ badge. When a grouped event is selected, siblings get a dotted outline.
- Right-click grouped event → "Ungroup", or `Ctrl+Shift+G`

**Mass Edit Dialog:**
- Right-click multi-selection → "Mass Edit", or fire `event.mass-edit` from command palette
- Rename, shift time, move to calendar, toggle flags (with `Alt+A/B/U/T` shortcuts), override color, delete all
- When multiple events are right-clicked, the context menu shows only bulk actions (Mass Edit, Duplicate All, Delete All, Copy N to Tomorrow/Date) — single-event actions are hidden

| Shortcut | Action |
|----------|--------|
| `Alt+↓` / `Alt+↑` | Hover next/prev event (preserve selection) |
| `Alt+Space` | Toggle event in multi-selection |
| `Alt+Shift+↓` / `Alt+Shift+↑` | Extend selection to next/prev |
| `Ctrl+Enter` | Select all search results |
| `g` | Group selected events |
| `Ctrl+Shift+G` | Ungroup selected events |

---

## 🛠️ Advanced Features

### Command Palette
**Shortcut:** `Ctrl+Shift+P`

A fuzzy-searchable list of all available actions. Useful for discovering actions and alternatives. Navigate with ↑↓ arrows, execute with Enter.

### Settings Dialog
**Shortcut:** `Ctrl+,`

Organized into tabs (General, Logging, Extensions) with collapsible sections within each tab. Searchable — type to filter settings by label. Extensions can register their own settings, which appear in the Extensions tab.

| Shortcut | Action |
|----------|--------|
| `Ctrl+F` | Focus the filter input |
| `Arrow Left/Right` | Switch between tabs |
| `Arrow Down/Up` | Jump to next/previous section header (when focused on a header) |
| `Page Up/Down` | Jump to previous/next section header (context-aware: from inside a section, jumps to that section's header or the next) |
| `Enter` or `Space` | Toggle collapse on focused section header |
| `Escape` | Close dialog (or clear filter if active) |

### Dialog Management
All popups are:
- **Movable**: Click and drag title bar to move
- **Resettable**: Press `Ctrl+R` (customizable) while a popup is open to reset it to center
- **Resizable**: Drag edges/corners to resize **!not implemented yet!**
- **Searchable**: Any dialog with a list has `Ctrl+F` search with real-time filtering **!not implemented yet!**

### Automation Rules

Create rules that automatically set event properties when new events are created. For example: "if the title contains 'factorio', set the calendar to 'Gaming'."

- Open the rules manager via the command palette (action: `rules.manage`).
- Each rule has **conditions** (what to match) and **actions** (what to set).
- Conditions use a Factorio-style builder: rows connected with AND/OR. AND-connected conditions are visually grouped; OR creates a break between groups. Click AND/OR labels to toggle.
- **Condition fields**: title, description, calendar, duration, is break, all-day.
- **Condition operators** (vary by field type): string: contains / doesn't contain, is / isn't, matches / doesn't match (regex), is empty / isn't empty; number: = / \u2260 / > / <; boolean: is; calendar: is / isn't.
- **Case sensitivity**: each string condition has an "Aa" toggle for case-sensitive matching (default: insensitive).
- **Action fields**: calendar, color, duration, is break, all-day.
- **"If unchanged" guard** (per action): for calendar, color, and duration actions, an optional "if unchanged" checkbox skips the action if the user manually changed that field.
- **Trigger scope** (per rule): "dialog only" (default — only when creating via the event dialog) or "all new events" (also paste, templates, etc.).
- **Confirmation** (per rule): optionally prompt before applying, with per-rule checkboxes.
- When multiple rules match, all apply in order — last wins for conflicting fields. Reorder rules in the list to control priority.

### Custom Views

**Shortcut:** `Ctrl+Alt+P` (view switcher)

Save and restore view state (view type, N-day count, visible calendars). Switch between custom views with fuzzy-find via the view switcher, or use the ☆ star dropdown in the header. Delete a custom view by pressing `Delete`/`Backspace` when it's focused in the switcher (confirmation prompt configurable in Settings).

---

## 🗑️ Trash & Recovery

- Deleted events/calendars move to `deleted/` (recoverable)
- You can **Open the trash** to: View, search, and restore deleted events
- Navigate trash items with **Arrow keys**, **Enter** to restore, **Delete/Backspace** to permanently delete
- Deleting from the trash **permanently deletes** the events

---


## RTL (Right-to-Left) Support
- Auto-detects language based on first character
- Per-element RTL/LTR (Hebrew title, English description each render correctly)

---

## CLI Usage

```
calendorio --help              # Show available flags
calendorio --list-files        # List paths to all data files (aligned output)
calendorio --list-extensions   # Show extensions in load order (built-in + user)
calendorio --import events.ics # Import events from an .ics file
calendorio --export events.ics # Export all events to an .ics file
```

The config supports `~` expansion in paths (`data_dir`, `user_extensions_dir`).

---

## Browser Mode

Calendorio can run in any browser (Firefox, Chrome, etc.) without Electron via a local HTTP server.

```
npm run serve                      # Start on localhost:3000, opens browser
npm run serve -- --port 8080       # Custom port
npm run serve -- --headless        # Don't open browser on startup
npm run serve -- --ip 0.0.0.0     # Listen on all interfaces (e.g. LAN access)
```

Opens your default browser automatically. Uses the same data directory as the Electron app — both modes read/write the same files.

**Differences from Electron mode:**
- Notifications use the browser Notification API (requires permission grant) instead of native OS notifications
- File change detection uses SSE polling instead of native file watching
- `getPlatform()` returns `'browser'` instead of the OS name

---

## Android Mode

Calendorio runs on Android via a Cordova WebView wrapper.

```
cd calendorio/cordova
source env.fish
npx cordova build android
adb install -r platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

Data lives in `Android/data/com.calendorio.app/files/data/` on the device as plain JSON files — browse them with any file manager, or sync them to desktop via Syncthing.

**Touch gestures:**
- Long-press → context menu (with haptic feedback)
- Horizontal swipe → navigate; with screen-third regions: top = day, middle = view-unit, bottom = shift
- Pull down at top → command palette (configurable action)
- Back button → close menu → close modal → close sidebar → deselect → exit

**Mobile UI:**
- Bottom navigation bar with quick actions
- Configurable action toolbar (Obsidian-style) above the bottom bar — use `toolbar.configure` to customize
- Full-screen dialogs, safe-area insets, virtual-keyboard-aware scrolling

**Sync:** background polls the data directory every 30s (configurable) and refreshes on app resume. Pair with Syncthing for desktop-mobile sync.

`getPlatform()` returns `'android'`.

---

## Testing

Three test layers, each targeting a different concern:

| Command | What | Speed |
|---------|------|-------|
| `npm test` | Unit tests (Vitest) — pure logic | < 1s |
| `npm run test:e2e` | Electron e2e (Playwright) — full app | ~1 min |
| `npm run test:browser` | Firefox e2e (Selenium) — server mode | ~30s |
| `npm run test:all` | All of the above | ~2 min |

Run `npm test` often during development. Run e2e before merging.

By default, e2e tests run **headless** (no window). Set `CALENDORIO_E2E_GUI=1` for visible windows during debugging.

(technical note: see `test/TESTING.md` for architecture details, writing new tests, and CI setup)
