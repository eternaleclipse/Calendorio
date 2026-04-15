# Calendar App -- Implementation Plan (Plan D)

See also: `guidelines` (persistent design principles), `plan` (original feature spec).

## What changed since Plan C

1. **Keyboard shortcut system built.** Central action registry with ~30 actions across 6 categories (Navigation, Views, Event Navigation, Event Actions, Quick Edit, Quick Edit Fine, UI). Each action supports multiple shortcuts (append). Customization dialog with capture mode, per-action reset, and persistent overrides in settings.json.
2. **Event selection.** `selectedEventId` in state. Arrow up/down navigates events. Selected event has visual outline. Keyboard actions (edit, delete, duplicate, quick-edit) operate on the selected event.
3. **Quick edit.** Move, extend, shrink events by configurable step (default 15 min) or fixed 5-min step. Move to next/prev day. All via keyboard.
4. **Bug fix: event dialog field graying.** CSS selector `.form-group .derived` was targeting descendants, not the element itself. Fixed to `.form-group.derived`. Also fixed radio button `checked` attribute to use DOM property.
5. **Break event design clarified** (not yet implemented -- see below).
6. **Time input keyboard navigation designed** (not yet implemented -- see below).

## Architecture

Same as Plan C. Electron (PC) + Capacitor (Android, later). Storage abstraction. No server.

## Current Project Structure

```
calendar-app/
  package.json          main.js          preload.js        vitest.config.js

  frontend/
    index.html
    css/
      main.css          calendar.css     components.css     mobile.css
    js/
      app.js            storage.js       state.js           keyboard.js
      views/
        week.js          day.js
      components/
        time-grid.js     day-column.js    event-block.js
        event-dialog.js  color-picker.js  group-panel.js
        header-bar.js    shortcuts-dialog.js
      interaction/
        drag.js
      util/
        date.js          time-calc.js     overlap.js         dom.js

  test/
    time-calc.test.js    overlap.test.js

  data/  (created at ~/.calendar-app/data/ on first run)
    events.json          groups.json      settings.json
    deleted/
      events.json        groups.json
```

## Data Model Updates

### Break event flag (new, not yet implemented)

Add to event schema:

```json
{
  "is_break": false
}
```

**Behavior when `is_break: true`:**
- When a break event overlaps a duration-defined event, the main event visually splits around the break.
- The main event's total active time (duration) is preserved -- the rendered end time is pushed later to accommodate the break gap.
- Deleting the break causes the main event's visual end time to move earlier (the gap closes).
- Two non-break events at the same time are simply shown side-by-side (normal overlap layout).
- The event editor has an "Is break" toggle.

**Rendering logic (to be built):**
1. For each duration-defined event, find overlapping break events.
2. Compute visual segments: split the main event at each break boundary.
3. Render each segment as a separate block, connected by a thin visual indicator on the left edge.
4. All segments share the same event ID -- clicking any segment selects/edits the parent event.
5. Moving the parent event moves all segments + breaks together (if grouped).

### Settings additions

```json
{
  "quick_edit_step_minutes": 15,
  "keyboard_shortcuts": {}
}
```

## Keyboard System

### Action Categories

**Navigation**: go-to-today (`t`), prev/next day/week (`ArrowLeft`/`ArrowRight`, `h`/`l`), prev/next day only (`Shift+Arrow`, `Shift+H`/`Shift+L`)

**Views**: day view (`d`), week view (`w`)

**Event Navigation**: next/prev event (`ArrowDown`/`ArrowUp`, `j`/`k`), deselect (`Escape`)

**Event Actions**: create (`c`, `n`), edit (`Enter`, `e`), delete (`Delete`, `Backspace`), duplicate (`Ctrl+d`)

**Quick Edit** (configurable step): move later/earlier (`Shift+ArrowDown`/`Up`), extend/shrink end (`Ctrl+ArrowDown`/`Up`), extend/shrink start (`Ctrl+Shift+ArrowUp`/`Down`), move to next/prev day (`Ctrl+ArrowRight`/`Left`)

**Quick Edit Fine** (fixed 5 min): same actions, no default shortcuts assigned -- user assigns what they want

**UI**: toggle sidebar (`b`), open shortcuts dialog (`Shift+?`, `Ctrl+/`), refresh (`r`)

### Time Input Keyboard Navigation (designed, not yet implemented)

Within datetime input fields in the event editor:
- Arrow up/down: adjust the focused segment (hour, minute) by 1
- Shift+up/down: adjust by 5
- Ctrl+up/down: adjust by 15 (configurable)
- Left/Right: move focus between segments (hour, minute, am/pm, date)
- Custom implementation using a purpose-built time-picker component (not native `<input type="datetime-local">`)

## Phase 1 Status

**Done:**
- [x] Project scaffold
- [x] Storage layer (init, atomic writes, locking, trash, high-level wrappers)
- [x] State store (reactive subscribe/set, batch updates)
- [x] time-calc.js + 20 tests passing
- [x] overlap.js + 9 tests passing
- [x] Core UI (time grid, day column, event block)
- [x] Week view + day view
- [x] Header bar (date nav, view switcher)
- [x] Event dialog (create/edit, 2-of-3, color picker, group selector)
- [x] Color picker (hex, palette, recent, native, inherit)
- [x] Group panel (tree, visibility toggles, create/edit/delete)
- [x] Drag interaction (move, resize top/bottom, 15-min snap)
- [x] Sync notification banner
- [x] Responsive sidebar collapse
- [x] Keyboard shortcut system (30 actions, customization dialog, persistent overrides)
- [x] Event selection (keyboard navigation, visual highlight)

**Remaining for Phase 1:**
- [ ] Time input keyboard navigation (custom time picker component)

**Recently completed (since Plan C):**
- [x] Break event flag (`is_break`) + visual splitting renderer
- [x] Break events split duration-defined events, push visual end later, segments connected by thin line
- [x] Groups "+" button fixed (inline input, Electron prompt() workaround)
- [x] Group edit dialog (name, parent, color picker, default duration, delete)
- [x] Group color picker (click dot for quick pick, gear icon for full dialog)
- [x] Sync banner no longer triggers from own writes (timestamp-based suppression)
- [x] Sidebar toggle (`b`) works on desktop (collapsed class)
- [x] Event blocks have right-side gap for click-to-create alongside
- [x] Adaptive resize handles (5px for ≤30min, 12px for longer)
- [x] Click vs drag distinction (drag-and-return = no-op, not edit)
- [x] Cross-day drag in week view (horizontal drag between columns with highlight)
- [x] All-day row is sticky (pinned below day headers when scrolling)
- [x] Click empty all-day row creates all-day event
- [x] Event dialog shows only 2 of 3 time fields (not all 3 grayed)
- [x] Duration picker as hours + minutes (h:mm)
- [x] Shortcuts dialog toggles with Shift+? (open/close)
- [x] Arrow keys in shortcuts dialog scroll the list, not the background
- [x] All-day event keyboard navigation order fixed

## Future Phases (updated)

**Phase 2**: Recurrence engine, month view, N-day view, saved views, indexed repeating events, Python CLI, config file (default timezone), E2E tests with Playwright, custom time-picker component

**Phase 3**: Android via Capacitor, mobile touch interactions, reminders/notifications (platform-abstracted API: notify-send on Linux, native on Android)

**Phase 4**: PowerPoint-style event grouping, week start / day order / free-scroll settings

**Phase 5**: Google Calendar read-only subscription, file attachments, sync conflict resolution, per-year file splitting

## Verification (updated)

1. `npm test` -- 29 unit tests pass
2. `npm start` -- Electron opens the app window
3. Create a group via "+" (inline input), edit via gear icon or name click
4. Change group color via dot click or edit dialog
5. Create an event, verify color inherits from group
6. Switch 2-of-3 radio -- only 2 fields show, duration as h+m picker
7. Mark event as "Break event", verify it splits overlapping duration-defined events
8. Keyboard: `j`/`k` to navigate events, `Enter` to edit, `Delete` to trash
9. Keyboard: `Shift+ArrowDown` to move selected event later
10. `Shift+?` opens/closes shortcuts dialog, arrow keys scroll the list
11. `b` toggles sidebar on desktop
12. `ArrowLeft`/`ArrowRight` navigate weeks, `d`/`w` switch views
13. Toggle group visibility, verify events hide/show
14. Drag event to different day in week view
15. Drag event and release in place -- no edit dialog opens
16. Click empty all-day row -- creates all-day event
17. Sync banner: edit data file externally, banner appears; save via app, no banner
