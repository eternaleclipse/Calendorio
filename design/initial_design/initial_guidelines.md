# Calendorio - The Power-User's Local Calendar

This document presents the design principles - both code design, and UI & UX design

## Core Philosophy

1. **Basic Code Infrastructure.** The calendar is a simple html-css-js page. This keeps it simple, clean, and portable.
No transpilation, no bundling, no package-manager-managed frontend dependencies.

2. **Fully local.** Each device (Focusing on Arch-i3wm and Android) runs the complete app with no server, no network, no external dependencies at runtime.
All data lives in local JSON files.
Synchronization between devices is handled by an external program (e.g. Syncthing or Dropbox) -- the app neither knows nor cares how files get synced.

3. **Extension Support.** The core will be as slim as possible, with extensive hooks and extensions support. Many features will come as extensions, shipped in the base app.

4. **Everything controllable by keyboard.** For PC, the mouse should not be necessary. Every action, navigation, and editing operation has a keyboard shortcut. Keyboard shortcuts are the primary interface; mouse is the secondary/alternative interface.

5. **Maximum user control.** The user should have fine-grained control over the app's behavior. If a value is hardcoded and could reasonably vary between users, it should be a setting. Applies to visual details (formats, suffixes, durations), behavioral choices (snap grids, auto-selection, confirmation prompts), and workflow parameters (search limits, scroll distances, toast timing).

6. **Factorio style GUIs.**
- Any GUI popup should be movable.
- Any GUI with a list of items should have a search box.
- "CTRL+F" should focus the search box
- "esc" should de-focus the search box, or close the popup (depending on whether the search box was focused). (On android - "esc" is replaced with the "back" button)
- the keyboard shortcut that opens the GUI should also close it if it's already open.

### Core Philosophy - Extra Details

1.1. **Storage abstraction.** The calendar code talks to `storage.js`, which talks to a platform backend (`preload.js` on Electron, `http-backend.js` in browser mode, Capacitor plugin on Android). Swapping platforms means writing a new backend, not touching the calendar code.
1.2. **Notification abstraction.** The calendar code calls `notify(message, options)`, which is implemented by the platform backend. This allows native notifications on each platform without coupling the calendar logic to any specific API.

2.1 **Local data storage - synchable.** Everything should be stored in datastructures that are easy to sync/merge. That is, `.json`, `.ini`, `.txt`.
2.1 **Local data storage - movable.** The `settings.json` file location should be configurable in the "build" (i.e. hardcoded in `storage.js`). The data folder should be configurable in the settings.

3.1 **Extension dependencies.** Each extension needs to have a list of dependencies, to resolve loading order.
This will also ease creating "extension groups", which will be extensions with no code, only dependencies.
Optional dependencies (`optionalDependencies`) only enforce load order — they don't pull the dependency into the load set.

Thus, we'll have only one extension, called "base", which will come with the app. This will be an dependency-only extension, which loads the other extensions we have.

4.1. **Keyboard shortcuts are customizable.** Each action can have multiple shortcuts assigned (append, not replace). Users can add, remove, and reset shortcuts via a dedicated settings dialog. Fine-grained and configurable-step variants exist side by side (e.g. "move 5 min" and "move by configurable step").

4.2. **Action naming conventions.** Every `registerAction` display name follows these rules:
- **Verb-first.** Every name starts with a verb — never a bare noun. "Open settings", not "Settings".
- **"selected"** for CRUD-style operations that act on the current selection (Edit, Delete, Duplicate, Copy/Move-to-date, Group, Ungroup, Mass edit, storage moves). Omitted in quick-edit (rapid-fire, category is sufficient), clipboard (universal Ctrl+C/V convention), and navigation (they *create* selection).
- **"selected day"** when referring to the day the user has navigated to — not "current day".
- **"Open X"** for actions that open a dialog or panel (not toggle). "Toggle X" for actions that open/close.
- **"Goto"** as one word — never "Go to".
- **Symmetric pairs.** When two actions are opposites (extend/shrink, next/previous), their names must be structurally identical except for the differing word. "Extend start time" / "Shrink start time", not "Extend start earlier" / "Shrink start later".
- **"Toggle X event"** for event property toggles — not bare "Toggle X". Keeps the noun explicit in the command palette.
- **Category grouping.** Actions of the same pattern share a category. All four event property toggles (break, all-day, uncertain, background) share "Event Toggles".

6.1. **Factorio style - movable pop-ups.** Similar to Factorio's UI design, every pop-up should be movable (draggable title bar) and resizable (drag edges/corners).
- Moveble - achieved by having all the "empty" space in the title bar, that is, the space in the title bar that has no buttons such as "X" or "search", be a space where click-and-drag will drag the pop-up.
- In order to assist the user in cases where the pop-up moved "too far", each pop-up will also have a "reset" ( 🔄) button, to reset the pop-up location
- Additionally, there will be a "settings -> Debug -> Reset all pop-up locations"

This includes event edit pop-ups, settings dialogs, calendar chooser, etc.

6.2. **Factorio style - searchable GUIs.** Any GUI with a list of items should have a search box that filters the items in real time.
- Ctrl+F should focus the search box when the GUI is open
- the search should happen "just in time", i.e. not wait for "enter".
- the search should highlight the matching elements.
- the search should show a "No results" message if nothing matches.

Examples:
- calendar chooser
- event list
- shortcut list

6.3 **Smart search.** Each search will be case in-sensitive.
Additionally, a setting to use fuzzy-find will be ON by default.
Additionally, a setting to use regex will be OFF by default.
(Cannot have both at the same time. It will be a radio button for "None / fzf / regex", as well as a check for "sensitive / insensitive")

6.4 **Search events.** A special search case is "search events", which will have a place in the side-bar for it.
Additionally, pressing "ctrl+f" or "/" will act as "goto event". It will focus on "search events", and after the user typing the search, and navigating with up/down arrows, pressing "enter" will move the view to the day/N-day/week/month of that event, and will have that event in focus. (`Ctrl+P` was reassigned to "create event from selected end to now".)

6.5 **Search events keys.** While searching for events, add a few checkboxes:
- search in event title
- search in event description
- search in event date (both start and end date. The calculated values, i.e. those after taking duration into account)
- search in event calendar name (i.e. the calendar the event belongs to).
Only "title" is available by default.
In the case where multiple results are found, they will be sorted by start-date.
The closes start-date to `now()` will be in the middle, and will be defaultly selected. Future events below, Past events above.

6.6 **Search date range.** The search panel has a date range filter: a checkbox toggles between searching all events (default) and restricting to today ± N days. The ± value defaults to `search_date_range_days` (default 7) and is adjustable with ↑/↓ arrow keys when the input is focused. When the filter is off, the "today ± N" controls are grayed out. Keyboard shortcuts exist for toggling the filter and adjusting the range; the adjust shortcuts auto-enable the filter.


## UI UX - Generic

7. **CTRL+Z.** Undo should be supported for all actions that change data.
(create/edit/delete events and calendars, move events, copy day/week, change colors, etc.).
- Setting option: The undo stack should (or shouldn't) persist across app restarts (e.g. stored in a JSON file alongside the data, such as `undo_stack.json`).
- UI: Any undo (or redo) action should show a toast notification describing what was undone/redone, and how many steps are in the undo/redo stack. For example: "Undid 'Move event X' (3 undos left)".
- UX: If the user requests "undo", and the latest action in the undo-stack is X minutes old (configurable in settings, default to 2), then the user will be prompted "are you sure you wish to undo [so and so]? That was done [X] minutes ago, at [yyyy-mm-dd hh:mm:ss]."
- add a "redo" and "undo" buttons at the top bar of the app.

8. **CTRL+U.** A soft undo. Similar to Sublime Text's.
It "undo"s "create/edit/delete" event, as well as "undo"s "shift view to next day/week", or "select another event" (via the arrow keys, or the search-event)

## UI UX - Events

9. **Event interface.**
- Each event should be RGB customizable - with easy color-picking (both "pick whatever you want", "provide hex RGB", "choose from last used", "choose from most common / saved colors")
- support for all-day events (they should be defined-by start+stop, and start at 00:00 and end at 23:59)
- reminders - mobile push notifications / PC desktop notifications

- event can be a "break event"

- event can be marked "Uncertain / Maybe", having a wobbly edge
- event can be marked "Background / Theme", being transperent

10. **Event data.** Each event will have:
- title
- description
- defined by: 2-of-3: start time, end-time, duration.
- time zone (extra feature: different time zone for start and stop of event, Useful for flights)

- location (link to google maps)
- location (link to web page)

11. **Multi-day events.** Multi-day events will have a toggle of "show fully" or "show in all-day" (e.g. an event from 20:00 to 04:00 the day after may be shown either in the all-day-events location over those two days, or in the regular events area)

### Breaks

12. **2-of-3 time model.** Every event is defined by exactly two of {start, end, duration}. The third is computed at read time.
The `defined_by` field records which two are authoritative.
This enables features like "study for 4 hours with a break in the middle" where the break splits the visual representation but the event's duration is unchanged.

13. **Break events and simultaneous events.** An event can be flagged as a "break event" (`is_break: true`).
When a break overlaps a **duration-defined** event (i.e. defined by start+duration or end+duration, but NOT start+end), the main event visually splits around the break, and its total active time (duration) stays the same -- the non-anchor boundary is pushed to accommodate the break gap.
The anchor point (the stored value) is sacred: for start+duration the start is fixed and the visual end is pushed later; for end+duration the end is fixed and the visual start is pushed earlier.
Deleting the break causes the non-anchor boundary to move back toward the anchor.
A start+end event is unaffected by breaks -- it has fixed boundaries.
Meanwhile, two non-break events at the same time are simply displayed side by side (overlap layout).
This distinction -- break vs. simultaneous, and duration-defined vs. boundary-defined -- is a core design choice.
The default `defined_by` for new events is `["start", "duration"]`.

### Actions (copy, move)

14. **Event actions.**
- Right click on an event will have a "duplicate" option, which will create a new event (will not open the "edit" menu)
- Right click on an event will have a "copy to tomorrow" / "move to tomorrow" options
- Right click on an event will have a "copy to another date" / "move to another date" options
- Right click on an event will have a "copy event details" / "cut event details" for clipboard operations
- Right click on an event will have a "save event as template" option, which will save the event under a "templates[events]" list (of {template_name: event data})

- Click and drag on the top-edge of the event (PC only) will alter it's start time and duration, while keeping it's end time.
- Click and drag on the bottom-edge of the event (PC only) will alter it's end time and duration, while keeping it's start time.
- The area (amount of pixels) for the top/bottom edge differs between short (lower-equal half an hour) or long (greater than half an hour) events. Both amounts should be configurable in the settings.

- Click and drag on an event will move it (i.e. will change the start and end time, but will keep the duration).
- Pressing "esc" while in the middle of click-and-drag will reset the event back.
- Click and drag an event will pop up two "bars" at the right- and left-edge of the screen. When hovering over those areas for X seconds (configurable, default 3), the view will go to the "next page" (next day for day view or N-day view, next week for week view. Doesn't apply for month-view.)

15. **Day actions.**
(applies in all views: day, N-day, week, month)
- Right click on a day will have a "copy to tomorrow" / "move day to tomorrow" options
- Right click on a day will have a "copy to another date" / "move day to another date" options
- Right click on a day will have a "save day as template" option, which will save the event under a "templates[days]" list (of {template_name: list of event data})

- Anyways, when copying the events to another day, a minimal "conflict check" will happen - only comparing event titles.
In the case of "one-of-the-copy-events.title in [list of titles of all events in the destination]", a prompt will ask the user whether to
-- keep only the new
-- keep only the old
-- keep both
-- "remember action for the next copies" (in this copy-action only)

16. **Week actions.**
(applies only in views: week, month)
Same right click options as in "Day actions", only now for the entire week.
"copy to next week" / "move to next week" / "copy to another week" / "move to another week" / "save week as template"

17. **Group events.** Allow selecting multiple events, and "grouping" them. Similar to powerpoint.
- Selecting multiple events (in PC) can be done via holding CTRL, moving with the arrow keys, and selecting via space bar. Or via ctrl-clicking
- Selecting multiple events (in mobile) can be done via click-and-holdling an event in-place, thus triggering a "select multiple events" mode.
- right-clicking any item out of the selected ones (on PC) or clicking a "group items" button on the "select-multiple-events" top-bar (on mobile) will group the events.
- We can even "group" another group. e.g. grouping events [A, B, C], then grouping [group 1, event D, event E].
- right-clicking a group will have a menu for "ungroup".

- click-and-drag on a group will move the entire group.
- right-click option on a group will have "duplicate" / "copy to tommorow" / "copy to another date" / "save group as template" / "repeat"

- the basic case is that the entire group has a strict start-time + end-time + duration. Thus, a group can only move, not extend/shrink.

### Repeating Events

18. **Occurrence number placeholder (%d) in recurrence titles.** When a recurrence rule's event title contains `%d`, each expanded occurrence replaces `%d` with a 1-based occurrence index. For example: daily repeat, end after 5, title "Lesson %d" → "Lesson 1", "Lesson 2", ... "Lesson 5".
The recurrence rule stores an optional `starting_index` (default 1). This field is needed when editing a recurring event from the middle of its sequence and choosing "apply changes from this occurrence onward": the new (forked) recurrence retains the original numbering by setting `starting_index` to the occurrence index at the split point. The "apply changes onward" dialog should show the current `starting_index` so the user can adjust it if desired.

18.1 **Smart operations on placeholder.** Support "some title {{%d + 2}}".
That is, a simple "%d" will be translated to the index.
A complex "{{expression}}" will support only "%d", "+-\*/%", integers, parentheses, and allowlisted function calls. (The \* escaping is for markdown).
Multi-operation: `{{%d * 3 + 2}}`. Brackets: `{{(%d + 3) % 7}}`.
Function calls: every named placeholder also works as a function, e.g. `{{day_name(expr)}}`, `{{month_name(expr)}}`, `{{yyyy(2026 + %d)}}`, `{{mm(%d)}}`. Smart modulus auto-wraps: weekdays mod 7, months mod 12, days mod 31, yy mod 100. No `eval()` or `new Function()` — uses a recursive descent parser.

18.2 **Special placeholders.** Further support the following:
- "{{week_number}}"
- "{{yyyy}}"
- "{{yy}}"
- "{{mm}}" (e.g. January -> "01")
- "{{m}}" (e.g. January -> "1")
- "{{dd}}" (e.g. Tuesday -> "03" if Sunday is the 1st day of the week)
- "{{d}}" (e.g. Tuesday -> "03" if Sunday is the 1st day of the week)
- "{{day_name}}" (e.g. Tuesday)
- "{{day_short_name}}" (e.g. Tue)

### Views

19. **Views are extensible.**
- Support: Day, N-day, week and month views.
- All time-grid-based views share the same day-column and event-block components.
- Additionally, any view, together with the status of shown/hidden calendars, can be saved as a "workspace" that can be switched to later.
- Allow changing workspaces like Sublime Text (ctrl+alt+p by default), which will pop a fuzzy-find dialog with the list of workspaces, and also allow creating a new workspace by saving the current state.

20. **RTL language support.** The UI should support right-to-left languages like Hebrew. This should apply to each "element" on its own.
For example, if the title is in Hebrew, show it as RTL. And if the description is in English, show it LTR.
Decide on RTL/LTR based on the first character in the text.
The fields that may contain Hebrew probably are "title" and "description", but others may be "calendar title", "day name"

21. **Create event.** Left-click on an empty location will open the "create event" popup.
- Defaults to "defined-by: start+duration", configurable in the settings.
- Defaults to "duration = 1hour", configurable in the settings.
If left-clicking on an empty location in the "all-day events" area, then the "all-day" event option will be ON by default in the "create event" popup.
- Click-and-drag on empty space in the time grid (day, N-day, week views) creates a new event by selecting a time range visually. A preview rectangle follows the pointer during the drag. Both start and end times snap to the `event_creation_snap_minutes` grid (default 15 min). On release, the event dialog opens with start + duration pre-filled. Pressing Escape cancels the drag. Implemented as the `drag_create` extension.
- **Adjacent creation**: `p` creates a new event starting at the selected event's end time. `Shift+p` creates one ending at the selected event's start time (start is computed from end minus the default calendar's duration). Both respect the user's `default_defined_by` setting.
- **Adjacent-to-now creation**: `Ctrl+P` creates a new event from the selected event's end to "now" (snapped to its own grid, `create_to_now_snap_minutes`, default 5 min — separate from the general event creation snap). Shows an error toast if "now" is before the event ends. A symmetric `create-before-from-now` action (no default shortcut) creates from "now" to the selected event's start. Both pass explicit `duration_minutes` to keep all three time values consistent.

21.1 **Keeping space for create-event.** The day-column (both in the all-day-events area, and the regular area) (in every view: day, N-day, week) will have a few pixels empty in the right side (the right side of the entire column. Not the right side of every single event), in order to ease creating events.
- For month-view, the day-box will have an empty space in the right.
- Next to the "1st day of the week is on the: [left]/right" option, we'll have a "day-column empty-space for create-event on the: left/[right]"

22. **Free-scrolling mode.** when disabled, scrolling down will stop at 24:00. When enabled, scrolling down will keep scrolling, so that scrolling enough would be like shifting all the days by one. Same for scrolling up above "00:00".
The side-area showing the hours should have some visual indication of "these hours are in a different day".

23. **Mobile landscape mode.** for mobile: support landscape mode (rotate screen)

### Calendars

24. **Multiple calendars.** Having different calendars for different topics.
For example:
- a "Main" calendar
- a "Transportations" calendar which will have a default event color
- a "Work" calendar with its own color
- a "kids" calendar with its own default color as well as a default notification of half an hour.
This may be reflected as a folder hirarchy in the datastructure, but nontheless, in the interface, it should look "like" folders.
E.g. having a "Health" calendar, "Health/Sport", "Health/Cooking", and "Kids".

Each calendar can be toggled shown/hidden.
Using the example above, being able to toggle the "Health" calendar to `hidden` would hide all the events under "Health", "Health/Sport", and "Health/Cooking".
When events are added to hidden calendars — via user choice, automation rules, or bulk copy — a toast shows how many events went to hidden calendars (e.g. "Added 3 event(s) to hidden calendars").

25. **Inheritance via null.**
- `event.color = null` means "inherit from the calendar's default_color".
- `event.reminders = null` means "inherit from calendar's default_reminders".
Resolution: `event.color ?? calendar.default_color ?? fallbackColor`. This allows mass-changing colors/reminders by updating the calendar, automatically affecting all events that haven't explicitly overridden.

## Other

26. **Recycle bin, not hard delete.** Deleted events and calendars move to `data/deleted/` rather than being destroyed. Users can restore or permanently delete from a trash view.

27. **No silent auto-refresh.** When the file watcher detects an external change (e.g. Syncthing updated a JSON file), the app shows a notification bar ("External changes detected -- Refresh"). The user decides when to reload. This avoids mid-edit confusion and leaves room for conflict resolution (like Jupyter's "choose disk or current state") in the future.

28. **Command Pallete.** Have a (ctrl+shift+p by default) command pallete, similar to Sublime Text or VSCode, that allows executing any action by name. This is an alternative to keyboard shortcuts and is discoverable by users who don't memorize shortcuts.

- The command-pallete will have "goto date", default "CTRL+G", in the command pallet: ":[date]".
The date format follows the `date_format_order` and `date_format_sep` settings.
Partial dates are supported: `:DD` (day only, current month+year), `:DD/MM` or `:MM/DD` (per settings order, current year).
No-separator shorthand: 2 digits (day), 4 digits (day+month), 8 digits (full date) — all follow settings order.
Also accepts `:YYYY-Www-DayName` (ISO week format).

29. **gmail integration.** Allow users to add multiple gmail calendars.
Allow each calendar to be "read-write" or "read-only"

## Implementation Details

30. **Atomic file operations.** All writes use write-to-tmp + rename. Advisory file locking (flock) prevents concurrent writes from CLI/another instance.

## Settings

31. **Dark theme by default.** CSS custom properties for all colors, easy to add light theme later.
All colors configurable in settings.

32. **Configurable, not opinionated.**

| Setting | Default |
|---------|---------|
| Week start day | Monday |
| Time format (12h / 24h) | 24h |
| Quick-edit step (minutes) | 15 |
| Event creation snap grid (minutes) | 15 |
| Create-to-now snap grid (minutes) | 5 |
| Default view (day / nday / week / month) | week |
| Day start hour (0–23) | 7 |
| N-day view columns (1–14) | 3 |
| Date format order (YYYY/MM/DD, DD/MM/YYYY, MM/DD/YYYY) | YYYY/MM/DD |
| Date format separator (/ - .) | / |
| Day name format (full / short / narrow) | short |
| Default defined-by (start+duration / start+end / end+duration) | start+duration |
| Free-scroll mode | OFF |
| RTL day order (earliest day on right) | OFF |
| Restore last view on startup | ON |
| Restore last selected day on startup | OFF |
| Event navigation jumps across views | ON |
| Auto-select first event on day/week navigation | ON |
| Tab wraps around events in the same day | ON |
| Show timezone selector in event dialog | OFF |
| Confirm before deleting events | OFF |
| After delete: select (next / previous / first in day / first in view / none) | previous |
| Add suffix when duplicating events | ON |
| Duplicate suffix text | "(copy)" |
| Track clipboard paste in undo stack | OFF |
| Break event display (title on all segments / time only) | title |
| Multi-day day-index suffix in all-day section | OFF |
| Multi-day day-index suffix in regular section | OFF |
| Toast notification duration (ms) | 3000 |
| Hour height / zoom (px) | 72 |
| Scroll step for Ctrl+J/K (px) | 200 |
| Search max results shown | 50 |
| Search date range default (± days) | 7 |
| Search date range: recurring events (each occurrence / base event) | each occurrence |
| Include hidden calendars in search | ON |
| Undo: age prompt threshold (minutes) | 2 |
| Undo: max stack size | 1,000 |
| Undo: persist across restarts | OFF |
| Free-scroll total hours | 30 |
| Event block minimum height (px) | 18 |
| Recurrence max expanded instances | 500 |
| Drag movement threshold (px) | 4 |
| Time picker digit entry timeout (ms) | 800 |
| Validation error dismiss timeout (ms) | 4000 |
| Time picker year range minimum | 2000 |
| Time picker year range maximum | 2099 |
| Log level (off / minimal / normal / verbose / debug) | normal |
| Log directory | logs/ |

Shortcuts are fully remappable.

## Platform Specific

33. **Narrow screens.** Sidebar collapses to hamburger on narrow screens.

### Extra Notes on Extensions

Most user-facing features are already implemented as extensions. The core only handles state, storage, rendering, and the extension API. Everything else — every keyboard shortcut, mouse interaction, and context menu — is an extension.

**Already implemented as extensions:**
- keyboard shortcuts for navigation, quick-edit, view switching, event CRUD, event toggles, UI operations (`navigation`, `quick_edit`, `view_shortcuts`, `event_ops`, `event_navigation`, `event_toggles`, `ui_shortcuts`)
- search events (`search_panel`)
- right-click menus and context menu items (`context_menu`, `templates`, `recurring_split`)
- drag/move/resize (`drag`)
- undo/redo (`undo`)
- command palette (`command_palette`)
- event visual modifiers — uncertain, background (`event_modifiers`)
- reminders and notifications (`reminders`)
- location and web link fields (`location_link`)
- external file change detection (`refresh_watcher`)

**Not yet extensions (could be in the future):**
- RTL support: currently a shared utility (`util/rtl.js`). Could become an extension via the event block decorator, but month view lacks a per-event decorator hook.
- repeating event title placeholders (`%d`, `{{week_number}}`): deep in the recurrence expansion path; needs a hook in the expansion engine.
- movable/searchable GUIs: would need hooks on popup creation.
- views: the four built-in views (day, nday, week, month) are registered via the same `registerView` API extensions use, but their registration lives in core's view-manager.
- gmail integration: naturally an extension ("just another calendar").

**Auto-discovery.** Built-in extensions are auto-discovered from `frontend/js/extensions/`. Adding a new `.js` file is enough — no list to update. Load order is controlled by `EXTENSION_LOAD_ORDER` in `utils/consts.js`; only extensions that genuinely need to load early are listed (currently just `undo`). Everything else loads at default priority, sorted alphabetically.

**CLI diagnostic.** `--list-extensions` prints every extension that would load (built-in and user) in resolved dependency order, then exits.

**Future: extension groups.** Once extension dependencies are implemented, a `core` meta-extension (no code, only dependencies) can ensure essential extensions always load together. A separate `base` group would cover optional features like templates or reminders.

**Future: unified menu interface.** Multiple components (command palette, context menu, shortcuts dialog, trash dialog) independently implement keyboard-navigable lists (↑↓/Enter/Esc). A future session will extract a shared "navigable list" component as the common kernel, while preserving each consumer's unique behavior (fuzzy search, positioning, scope toggles, etc.).

## Local Calendars (Default Organization)

34. **Local calendar default.** On first install, all users get a hardcoded "Local" calendar (`id: 'local-default'`).
All new events and new calendars default to the "Local" calendar as their parent. This prepares the calendar hierarchy for future external calendars
(Gmail, Outlook, etc.) which will live under an "External" calendar. Users can create sub-calendars under "Local"
(e.g., "Local/Work", "Local/Personal"). Calendar creation is available via the `calendar.create` action (no default shortcut) — opens an inline input in the sidebar.

## Location and Web Link

35. **Event location and web_link.** Every event has optional `location` and `web_link` fields.
- `location` — text field; stores free-text location info (e.g., "Conference Room 3A", "1600 Pennsylvania Ave").
- `web_link` — URL field; stores a link (e.g., to a Zoom meeting, Google Meet, or event website).
These fields are exposed via the `location_link` extension, which adds inputs to the event dialog.
Extensions can parse and linkify these fields (e.g., turn URLs into clickable links in the event display).

## Reminders and Notifications

36. **Reminder types and granularity.** Reminders are stored as `{ type, value }` objects where type is one of:
- `'minutes_before'` — fires N minutes before event start (value: integer, ±10,000 limit)
- `'hours_before'` — fires N hours before event start (value: integer, ±1,000 limit)
- `'days_before'` — fires N days before event start (value: integer, ±1,000 limit)
- `'weeks_before'` — fires N weeks before event start (value: integer, ±250 limit)
- `'at_time_of_event'` — fires at event start time (no value field)

Negative values are supported: `{ type: 'minutes_before', value: -30 }` fires 30 minutes after event starts.

37. **Reminder inheritance.** `event.reminders` can be:
- `null` — inherit from event's calendar default (`calendar.default_reminders`)
- `[]` — no reminders for this event
- `[...]` — explicit reminder list overriding the calendar default

Resolution: `event.reminders ?? calendar.default_reminders ?? []`.

38. **Reminder notifications.** Reminders are checked every 30 seconds. When a reminder's fire time falls within
the 30-second check window, an OS notification is sent (via `notify-send` on Linux, native API on other platforms).
- Notifications are keyed by `eventId + occurrenceDate + minutesBefore` to avoid duplicates.
- Notification auto-dismisses based on event end time (or start time, configurable).
- Multiple reminders on the same event use `notify-send -r` (replace-id) so earlier reminders are replaced by later ones.

## Recurring Event Splitting

39. **Occurrence-specific edits for recurring events.** When right-clicking a specific occurrence of a recurring event,
users see three split options:
- **Delete this occurrence** — adds the occurrence date to `recurrence.exceptions` (soft delete).
- **Split: this event stands alone** — adds exception to parent + creates new standalone event for this occurrence.
- **Split from here forward** — truncates the parent series (end_date = day before this occurrence) + creates new recurrence starting at this occurrence.

All split operations are undo-able (wrapped in `beginUndoGroup / endUndoGroup`). Users can Ctrl+Z to reunite split series.

40. **Keyboard + mouse UX for recurring events.** When a user selects a recurring event (by clicking or keyboard navigation):
- All instances of that event are visually highlighted (they share the parent's ID).
- Quick-edits (Shift+↑↓) shift all instances together (they update the parent's start time).
- Right-click (or Menu key) on a specific occurrence shows split options for that individual occurrence.
- The UI tracks `selectedRecurrenceDate` in state, allowing keyboard-only access to occurrence-specific operations.

## Dialog Extension Hooks

41. **Event dialog bus events.** The event dialog emits two new bus events to allow extensions to inject custom fields:
- `eventDialog:opened` — fired after dialog is fully built, before change detection snapshot.
  Extensions receive `{ event, modal, formData, isNew }` and can inject DOM elements and set initial values in `formData`.
- `eventDialog:saving` — fired in the save button handler, after `collectFormValues()`.
  Extensions receive `{ event, changes, modal, formData, isNew }` (mutable `changes` object) and can add fields to be saved.

## Logging

42. **Structured logging.** The app writes structured logs to daily files (`calendorio-YYYY-MM-DD.log`) in a configurable directory (default: `<data_dir>/logs/`).
- Five levels: `off`, `minimal`, `normal` (default), `verbose`, `debug`. Errors always logged unless `off`.
- Backend (`utils/log-ops.js`): append-only file I/O exposed via `storageBackend.appendLog()`.
- Frontend (`util/logger.js`): `createLogger(module)` returns `{ info, warn, error, debug }`.
- Bus events are auto-logged via `bus.onAny()` — no need to add log calls in every module.
- Extensions use `calendar.createLogger(name)` for scoped logging.
- Settings: `log_level` and `log_dir` in `settings.json`, editable in Settings > Logging tab.

## Multi-Selection

42. **Multi-selection is first-class.** All event operations (delete, duplicate, quick-edit moves, toggle marks, drag) are multi-selection-aware via `calendar.forEachSelected()`. When 2+ events are selected, the operation applies to all and wraps in an undo group. Navigation uses file-manager semantics: `Alt+Arrow` hovers without selecting, `Alt+Space` toggles into selection, `Alt+Shift+Arrow` extends the selection. Right-click inside an existing multi-selection preserves it and shows bulk menu items (Mass Edit, Duplicate All, Delete All). `Ctrl+Enter` in search selects all results. A Mass Edit dialog provides shift-time, move-calendar, toggle-flags, and color-override in one batch.

## Event Mark Toggle Shortcuts

43. **Keyboard shortcuts for event marks.** Four boolean event properties ("marks") can be toggled via keyboard shortcut, both when an event is selected and inside the event edit dialog. When multiple events are selected, the toggle uses the primary event's state to determine the new value for all.

| Shortcut | Mark | Ownership |
|----------|------|-----------|
| `Alt+B` | Break event | Core (`event-actions.js`) — affects layout (break-splitting) |
| `Alt+A` | All-day event | Core (`event-actions.js`) — affects layout (all-day partitioning) |
| `Alt+U` | Uncertain / Maybe | Extension (`event_modifiers.js`) — visual only (wobbly edges) |
| `Alt+T` | Background / Theme | Extension (`event_modifiers.js`) — visual only (transparent) |

Break and all-day shortcuts live in core because they are structural properties defined in `DEFAULT_EVENT` with deep layout coupling. Uncertain and background shortcuts live in the extension that gives them visual meaning. Both use a capture-phase keydown listener during `eventDialog:opened` to work inside the modal.

## Navigation Shortcuts

44. **h/l match arrow keys and modifiers.** Plain `h`/`l` = prev/next day. `Ctrl+H`/`Ctrl+L` = prev/next view unit. `Shift+H`/`Shift+L` = move event to prev/next day. `Ctrl+Shift+H`/`Ctrl+Shift+L` = move event by period. All match Arrow equivalents. Day navigation picks the event whose start time is closest to the currently selected event; view-unit navigation and the no-selection fallback use "now"-anchor (today) or first event.

44.1 **View anchor shift.** `Alt+Shift+←/→` (or `Alt+Shift+H/L`) shifts the view window by 1 day. In N-day fixed mode this shifts the block alignment; in week view it shifts the week start day. The offset is session-only (`ndayAnchorShift` / `weekAnchorShift` in RAM state) and resets on restart. When shifted, the corner label shows the offset (e.g., "5d (+2)") — clicking it resets. A `nav.reset-shift` action (no default shortcut) also resets. In N-day scroll mode and other views, the shortcut is equivalent to single-day navigation with view-level event selection.

## Search

45. **Search scope toggles are individually customizable.** Each scope (Title, Description, Date, Calendar, Trash) is registered as its own keyboard action. A chord prefix (`Ctrl+B` by default) also provides quick access via `Ctrl+B` then `T/S/D/C/R`. Changed from `Ctrl+K` to avoid collision with scroll-up.

46. **Search results highlight today.** Event dates matching today are rendered in accent color with bold weight (CSS class `.search-result-today`).

47. **Search result navigation selects events.** Arrow-key browsing through search results calls `selectEvent()` and emits `navigate` to jump the view. This makes the highlighted result the app's selected event, so all event shortcuts (edit, delete, quick-edit, context menu, etc.) work on it. Right-click or ContextMenu key on a search result opens the context menu at the result's position. The search panel exposes `onResultNavigate` and `onResultContextMenu` callbacks for this.

48. **Search date range filter.** A checkbox toggles between "all events" and "today ± N days". The ± days input defaults to `search_date_range_days` (default 7, configurable in Settings). ↑/↓ arrow keys adjust the value when the input is focused. Three keyboard actions are registered: toggle the filter (`search.toggle-date-range`), increase range (`search.date-range-increase`), decrease range (`search.date-range-decrease`). The increase/decrease shortcuts auto-enable the filter if it was off. When disabled, the "today ± N" label and input are visually dimmed.

49. **Search date range recurrence mode.** Setting `search_date_range_recurrence` (default `"each"`) controls how recurring events interact with the date range filter. `"each"` expands recurring events into individual occurrences within the range — a daily event from 3 months ago with an occurrence today matches "today ± 1". `"base"` checks only the parent event's start date. Trash/deleted events always use base mode. The expansion uses `getExpandedEvents()` from `state.js`, a general form of `getVisibleEvents()` that accepts an `includeHidden` option.

50. **Search includes hidden calendars.** Setting `search_include_hidden_calendars` (default `true`) controls whether events from hidden calendars appear in search results. Hidden-calendar results are fully interactive (navigate, edit, right-click) — hidden means "not rendered in the grid", not "inaccessible". They appear with reduced opacity in results. This is distinct from deleted events, which are read-only and in trash.

## Undo

51. **Max undo stack is configurable.** Setting `max_undo_stack` (default 10000). The undo extension reads `calendar.getState('settings')?.max_undo_stack` at push time.

52. **Ctrl+Z auto-focuses restored events.** When undoing a delete, the restored event is selected and the view navigates to its date. Implemented via `selectAfterUndo` field on delete undo entries.

52.1 **Calendar operations are undoable.** Deleting, editing, and toggling visibility of calendars are tracked in the undo stack. Deleting a calendar with sub-calendars creates a single undo entry that restores the entire hierarchy and re-associates orphaned events. Visibility undo uses `applyCalendarVisibilitySnapshot` to restore the exact previous state.

## Multi-day Events

53. **Day index suffix.** Multi-day events can show "(day X/Y)" after the title. Two independent boolean settings control this:
- `allday_section_day_suffix` — for events rendered in the all-day row
- `regular_section_day_suffix` — for events rendered in the time grid

## Calendar Defaults

54. **Default event duration lives on the Local calendar.** The root "Local" calendar seeds with `default_duration_minutes: 60`. New calendars inherit duration from their parent via `resolveCalendarDuration()`. No hardcoded 60-minute default in the settings dialog. The calendar dialog resolves the displayed duration from the parent hierarchy when the calendar itself has no override.

## Settings & Extension Settings

55. **Data-driven settings dialog.** Settings are defined declaratively in `SETTINGS_SCHEMA` (`components/settings-schema.js`) — a nested object `{ tabName: { sectionName: [fieldSpecs] } }`. Field types: `select`, `number` (with min/max/suffix clamping), `checkbox`, `text`. Adding a new setting = add to `INITIAL_DATA.settings()` + add to schema. The generic renderer handles DOM creation and value collection. Keyboard: Arrow Left/Right switches tabs, Arrow Down/Up and Page Up/Down jump between section headers (arrows only from a focused header; Page keys are context-aware from anywhere), Enter/Space toggles collapse.

56. **Extension settings namespace.** Extensions store settings at `settings.extensions.<ext_name>.<key>`. API: `calendar.getExtensionSetting(key, default)`, `calendar.setExtensionSetting(key, value)`. Extensions register UI fields via `calendar.registerSettings(displayName, fields)` — these render in the Extensions tab of Settings.

57. **User extensions directory.** Setting `user_extensions_dir` (default `""`) — path to load additional extensions from. When set, the loader discovers `.js` files in that directory after built-in extensions.

58. **First-press anchors to "now".** When no event is selected and today is visible in the current view, ↓ selects the first event after the current time and ↑ selects the last event before it. When today is not in view, the original first/last behavior applies. This applies uniformly: Arrow keys, Tab, multi-selection navigation (Alt+Arrow, Alt+Shift+Arrow), and auto-select on view/day navigation all anchor near "now" when today is in view.

59. **Storage area.** A persistent "parking lot" — a day-column in a right panel, not bound to any date. Events are flagged with `extra_data: { storage: true, storage_day: <tabId> }` and live in the regular events array. Core provides `registerRightPanel(element)` + toggle methods. The `storage_area` extension is a base extension with `dependencies = ['undo']`. Shortcuts: `s` (toggle panel), `Shift+S` (toggle focus), `Ctrl+Shift+S` (move to/from storage, restores to selected day), `Ctrl+Left/Right` (switch tabs when storage focused), `Shift+Left/Right` (move event between tabs). All operations are standard `updateEvent` calls — undo works automatically. Search panel supports a dynamic "Storage" scope via `search:registerScope` bus event. Drag between calendar and storage works via `drag:drop` bus event interception.

59.1 **Storage tabs.** The storage panel supports dynamic named tabs. Each tab is a separate `storage_day` value. Tab metadata persisted in `storage_tabs.json` via `calendar.writeDataFile()`. Default: one tab `{ id: 0, name: "Storage" }`. Users can add (+), rename, delete (middle-click or right-click), and rename tabs. Active tab is persisted across restarts. All operations (clear, move-to, move-from, slot clicks, drag drops) target the active tab. Tab switching auto-selects the first event in the new tab.

59.2 **Storage copy/move to date.** Right-click the storage panel header or a tab to copy/move all events in that tab to a calendar date (selected day, day after selected, or a picked date). "Selected day" and "day after selected" are relative to the main calendar view's `currentDate`, not the system date. Uses the submenu convention (`Copy / Move "TabName"… → children`). Preserves time-of-day, strips storage flags, runs title-based conflict checking with "remember for this copy" checkbox. Uses shared helpers from `util/copy-helpers.js`. Both operations wrap in an undo group.

59.2.1 **Storage copy/move to tab.** The same submenu includes "Copy to Tab…" / "Move to Tab…" items (shown only when 2+ tabs exist). Opens a `promptTab` dialog with a NavigableList of available tabs plus a "+ New tab" option that creates a tab inline. Copies/moves all events from the source tab to the target tab with conflict checking. Single-event copy/move to tab is also available via the event context menu (`contextMenu:opening` hook) — shows a submenu listing other tabs directly. Keyboard actions: `storage.copy-to-tab`, `storage.move-to-tab` (empty defaults).

59.2.2 **Main-view event copy/move to storage.** Right-clicking a main-view event shows "Copy to Storage…" / "Move to Storage…" submenus listing all storage tabs. `copyToStorage` duplicates the event with storage flags; `moveToStorage` updates the event in place. Keyboard actions: `storage.copy-event-to-storage`, `storage.move-event-to-storage` (empty defaults, mainView zone) — these open the tab picker dialog.

59.2.3 **Day copy/move to storage.** Right-clicking a day header shows "Copy day to Storage…" / "Move day to Storage…" submenus. `copyDayToTab` copies all non-storage events from that day into a storage tab; `moveDayToTab` moves them. Both support conflict checking.

59.3 **Storage context propagation.** When a storage event is selected and a new event is created (via `p`, `Shift+p`, `Ctrl+P`, etc.), the new event inherits storage context via `eventDialog:opened` and `eventDialog:saving` hooks. This keeps all storage logic in the storage extension — no coupling into event_ops.js or other creation paths.

59.4 **Keyboard delegation pattern.** `Ctrl+Left/Right` and `Shift+Left/Right` are registered once (in navigation.js and quick_edit.js respectively). When a storage event is focused, they delegate to `storage.prev/next-tab` or `storage.move-to-prev/next-tab` via `calendar.fireAction()`. No dual registration, no collision warnings.

## Automation Rules

60. **Event creation rules.** Users define rules that fire when new events are created, automatically setting event properties based on conditions. Example: "if title contains 'factorio', set calendar to 'Gaming'." Conditions use a Factorio-style builder with AND/OR connectors (Disjunctive Normal Form). Multiple rules can match — all apply in order, last wins for conflicting fields.

61. **Rule trigger scope.** Per-rule setting: `"dialog_only"` (fires in `eventDialog:saving`, has precise `_touched` context) or `"all_new"` (also fires in `event:created` for paste/template/import events). Default: dialog only.

62. **Per-action "if unchanged" guard.** Each action can optionally be marked `only_if_untouched`. When set, the action is skipped if the user explicitly changed the target field in the dialog (checked via `_touched`). Supported for `calendar_id`, `color`, and `duration_minutes`. For non-dialog events (`event:created`), actions with this flag are always skipped (no `_touched` context available).

63. **Rule confirmation.** Per-rule setting (with global default). When enabled, the save is cancelled via the `cancelled` flag on `eventDialog:saving`, a prompt overlay shows the matching rules with checkboxes, and on approval the save button is re-clicked with stashed changes.

64. **`eventDialog:saving` cancelled flag.** The `eventDialog:saving` payload now includes `cancelled: false`. Any handler can set it to `true` to abort the save — the dialog stays open. General-purpose mechanism, not specific to rules.

65. **Clipboard source highlight.** When a calendar is copied (Shift+right-click on event, or `Ctrl+Shift+C`), the source event ID is remembered. While Shift is held, a green inset ring (`.clipboard-source` CSS class, `box-shadow: inset`) highlights the source event. Uses compound CSS rules to coexist with selection's blue glow. Shift+right-click on empty space clears the calendar clipboard. Edge cases handled: source not in view (no-op), view re-render while Shift held (re-applied via `view:rendered`), window blur (treated as Shift release). The three call sites that copy calendar+color are deduplicated into `copyCalendarFromEvent()`.

66. **Adaptive compact layout for short events.** Three stages based on block pixel height, all derived from content fitting:
    - **Normal** (>= 32px): standard padding, title + time on separate lines.
    - **Compact** (28–31px, class `event-compact`): tighter padding (0px vertical), title + time both visible. Threshold: title (12px font) + time (11px font) + standard padding (4px) ≈ 32px.
    - **Compact + time hidden** (< 28px, classes `event-compact` + `event-time-hidden`): title only — time doesn't fit even with compact padding. Title (~14px) + time (~13px) ≈ 28px with compact padding.
    - **Micro** (< 16px, class `event-micro`): smaller font (10px), minimal padding. Only reachable with `event_block_min_height_px` set below default 18px.
    Break events use a lower minimum height (4px vs the configurable `event_block_min_height_px`) to avoid visually overlapping adjacent segments. No new settings — behavior adapts automatically to zoom level.

67. **Detail tooltip for compact events.** The `detail_tooltip` extension listens to `selection:changed` and `view:rendered`. When the selected event block has the `event-time-hidden` class (time not visible in the block), a fixed-position tooltip appears beside the block showing title and time range (read from the block's `title` attribute). Positioning: prefer right of block, flip to left if it would overflow the viewport. Dismisses on scroll, deselect, or new selection. Extension setting: `enabled` (default ON), registered via `calendar.registerSettings()`.

## Not in Scope (Explicitly Deferred)

- No accounts, no authentication, no multi-user
- ~~No server-side logic, no REST API, no WebSocket~~ — browser mode adds a minimal HTTP server (`server.js`) that replicates the Electron preload interface via REST + SSE. No framework dependencies.
- No framework (React/Vue/Svelte) unless complexity truly demands it
- No build step unless ES module limits are hit

---

Each time we create a new plan, we create a new file (create "plan_new.md", and I'll manually move it later to "plan_B.md", "plan_C.md", etc.)

Whenever we create a new feature, update `new_user_intro.md`
