# Calendar App -- Design Guidelines

Persistent design principles. These don't change between plan revisions.

## Core Philosophy

### Code Design

1. **Fully local, fully self-contained.** Each device (PC or phone) runs the complete app with no server, no network, no external dependencies at runtime. All data lives in local JSON files. Synchronization between devices is handled by an external program (e.g. Syncthing) -- the app neither knows nor cares how files get synced.

2. **HTML/CSS/vanilla JS, no framework, no build step.** The GUI is a single HTML page with ES modules. This keeps it simple, portable, and inspectable. No transpilation, no bundling, no package-manager-managed frontend dependencies.

3. **Storage abstraction for portability.** The calendar code talks to `storage.js`, which talks to a platform backend (`preload.js` on Electron, Capacitor plugin on Android). Swapping platforms means writing a new backend, not touching the calendar code.

4. **Notification abstraction.** The calendar code calls `notify(message, options)`, which is implemented by the platform backend. This allows native notifications on each platform without coupling the calendar logic to any specific API.

### User Interface

5. **Everything controllable by keyboard.** The mouse should not be necessary. Every action, navigation, and editing operation has a keyboard shortcut. Keyboard shortcuts are the primary interface; mouse/touch is the secondary/alternative interface.

6. **Keyboard shortcuts are customizable.** Each action can have multiple shortcuts assigned (append, not replace). Users can add, remove, and reset shortcuts via a dedicated settings dialog. Fine-grained and configurable-step variants exist side by side (e.g. "move 5 min" and "move by configurable step").

7. **Factorio style - movable pop-ups.** Similar to Factorio's UI design, evety pop-up should be movable (draggable title bar) and resizable (drag edges/corners). This includes event edit pop-ups, settings dialogs, calendar chooser, etc. This allows users to customize their workspace and avoid obstructing important information.
For the resize to handle "mistakes", a "reset size/position" option can be added to the pop-up's context menu.

8. **Factorio style - searchable GUIs.** Any GUI with a list of items should have a search box that filters the items in real time.
Additionally, Ctrl+F should focus the search box when the GUI is open, and show a "No results" message if nothing matches.
Additionally, the search should happen "just in time", i.e. not wait for "enter".
Additionally, the search should highlight the matching elements.
Examples:
- calendar chooser
- event list
- shortcut list

9. **RTL Language Support.** The UI should support right-to-left languages like Hebrew. This should apply to each "element" on its own.
For example, if the title is in Hebrew, show it as RTL. And if the description is in English, show it LTR.
Decide on RTL/LTR based on the first character in the text.
The fields that may contain Hebrew probably are "title" and "description", but others may be "calendar title", "day name"

10. **Copy day.** Right click on a day -> copy to tommorow / copy to another date (and choose) / save day template

11. **Copy week.** Right click on a week -> copy to next week / copy to another week (and choose) / save week template

12. **Copy event.** Right click on an event -> duplicate / copy to another date (and choose) / save event template

13. **CTRL+Z.** Undo should be supported for all actions that change data (create/edit/delete events and groups, move events, copy day/week, change colors, etc.).
Setting option: The undo stack should (or shouldn't) persist across app restarts (e.g. stored in a JSON file alongside the data).
UI: Any undo (or redo) action should show a toast notification describing what was undone/redone, and how many steps are in the undo/redo stack. For example: "Undid 'Move event X' (3 undos left)".

## Data Model Principles

14. **2-of-3 time model.** Every event is defined by exactly two of {start, end, duration}. The third is computed at read time. The `defined_by` field records which two are authoritative. This enables features like "study for 4 hours with a break in the middle" where the break splits the visual representation but the event's duration is unchanged.

15. **Break events and simultaneous events.** An event can be flagged as a "break event" (`is_break: true`). When a break overlaps a **duration-defined** event (i.e. defined by start+duration or end+duration, but NOT start+end), the main event visually splits around the break, and its total active time (duration) stays the same -- the rendered end time is pushed later to accommodate the break gap. Deleting the break causes the main event to "shrink" (end time moves earlier). A start+end event is unaffected by breaks -- it has fixed boundaries. Meanwhile, two non-break events at the same time are simply displayed side by side (overlap layout). This distinction -- break vs. simultaneous, and duration-defined vs. boundary-defined -- is a core design choice. The default `defined_by` for new events is `["start", "duration"]`.

16. **Occurrence number placeholder (%d) in recurrence titles.** When a recurrence rule's event title contains `%d`, each expanded occurrence replaces `%d` with a 1-based occurrence index. For example: daily repeat, end after 5, title "Lesson %d" → "Lesson 1", "Lesson 2", ... "Lesson 5".
The recurrence rule stores an optional `starting_index` (default 1). This field is needed when editing a recurring event from the middle of its sequence and choosing "apply changes from this occurrence onward": the new (forked) recurrence retains the original numbering by setting `starting_index` to the occurrence index at the split point. The "apply changes onward" dialog should show the current `starting_index` so the user can adjust it if desired.

17. **Inheritance via null.** `event.color = null` means "inherit from the group's default_color". `event.reminders = null` means "inherit from group's default_reminders". Resolution: `event.color ?? group.default_color ?? fallbackColor`. This allows mass-changing colors/reminders by updating the group, automatically affecting all events that haven't explicitly overridden.

18. **Recycle bin, not hard delete.** Deleted events and groups move to `data/deleted/` rather than being destroyed. Users can restore or permanently delete from a trash view.

19. **Atomic file operations.** All writes use write-to-tmp + rename. Advisory file locking (flock) prevents concurrent writes from CLI/another instance.

## Sync and Conflict

20. **No silent auto-refresh.** When the file watcher detects an external change (e.g. Syncthing updated a JSON file), the app shows a notification bar ("External changes detected -- Refresh"). The user decides when to reload. This avoids mid-edit confusion and leaves room for conflict resolution (like Jupyter's "choose disk or current state") in the future.

## UI Principles

21. **Dark theme by default.** CSS custom properties for all colors, easy to add light theme later.

22. **Responsive.** Sidebar collapses to hamburger on narrow screens. Touch interactions are a later phase.

23. **Views are extensible.** Day, N-day, week and month views. All time-grid-based views share the same day-column and event-block components.
Additionally, any view, together with the status of shown/hidden calendars, can be saved as a "workspace" that can be switched to later
Allow changing workspaces like Sublime Text (ctrl+alt+p by default), which will pop a fuzzy-find dialog with the list of workspaces, and also allow creating a new workspace by saving the current state.

24. **Configurable, not opinionated.**
- Week start day
- time format (12h/24h)
- quick-edit step size
- default view
- day start hour
- date format (yyyy/mm/dd)
- day format (Sun / Sunday / Su / Custom)
- days can go first-day-of-the-week on the left or on the right
-- all in settings.
Shortcuts are fully remappable. We don't hardcode assumptions about how people use calendars.

25. **Command Pallete.** Have a (ctrl+shift+p by default) command pallete, similar to Sublime Text or VSCode, that allows executing any action by name. This is an alternative to keyboard shortcuts and is discoverable by users who don't memorize shortcuts.

26. **Extensions.** The app should have an extension system that allows users to add new features without modifying the core code. Extensions can be simple JS files that interact with the calendar via a defined API (e.g. `calendar.on('eventCreated', callback)` or `calendar.addMenuItem('My Action', callback)`). This allows for user-created plugins, themes, and integrations.
If possible, try to move as many core-features to extensions, so that the app itself will be a minimal "extension host" with only the essential calendar logic, and most features implemented as extensions. For example, the "copy day/week/event" features could be extensions that listen to right-clicks and add context menu items.

## Not in Scope (Explicitly Deferred)

- No accounts, no authentication, no multi-user
- No server-side logic, no REST API, no WebSocket (Electron's local file access is sufficient)
- No framework (React/Vue/Svelte) unless complexity truly demands it
- No build step unless ES module limits are hit
- Python CLI is a separate optional tool, not part of the core app
