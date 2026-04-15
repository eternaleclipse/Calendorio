# Calendar App -- Implementation Plan (Plan E)

See also: `guidelines` (persistent design principles), `plan` (original feature spec).

## What changed since Plan D

1. **Phase 1 complete.** Custom time picker component replaces native `<input type="datetime-local">` in event dialog. Arrow keys adjust segments (year, month, day, hour, minute), Shift for x5, Ctrl for x15/x3. Direct digit entry with auto-advance. Scroll wheel support.
2. **N-day view.** New `views/nday.js` -- configurable day count (default 3). Anchored to currentDate, not week start. Navigation moves by N days. Keyboard shortcut `3`.
3. **Month view.** New `views/month.js` -- grid of weeks, event indicators (colored dots + time + title for timed events, full-color bars for all-day). Click day navigates to day view. Keyboard shortcut `m`.
4. **Recurrence engine.** New `util/recurrence.js` -- supports daily/weekly/monthly/yearly with interval, days_of_week (weekly), end conditions (never/count/date), exception dates. 12 unit tests passing. Recurrence UI in event dialog (type selector, interval, day-of-week buttons, end condition). State's `getVisibleEvents` expands recurring events. Clicking a recurrence instance edits the base event.
5. **Bug fixes from testing round:**
   - Break/segment overlap column fix (overlap layout runs on original events, segments inherit column)
   - All segments of split event now highlighted on selection (querySelectorAll)
   - Copy button in event dialog (creates duplicate with " (copy)" suffix)
   - Discard confirmation on Escape/Cancel when form has unsaved changes

## Architecture

Same as Plan D. Electron (PC) + Capacitor (Android, later). Storage abstraction. No server.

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
        week.js          day.js           nday.js            month.js
      components/
        time-grid.js     day-column.js    event-block.js
        event-dialog.js  color-picker.js  group-panel.js
        header-bar.js    shortcuts-dialog.js  time-picker.js
      interaction/
        drag.js
      util/
        date.js          time-calc.js     overlap.js         dom.js
        recurrence.js

  test/
    time-calc.test.js    overlap.test.js  recurrence.test.js

  data/  (created at ~/.calendar-app/data/ on first run)
    events.json          groups.json      settings.json
    deleted/
      events.json        groups.json
```

## Recurrence Data Model

Added to event schema:

```json
{
  "recurrence": {
    "type": "weekly",
    "interval": 1,
    "days_of_week": [0, 2, 4],
    "end_type": "count",
    "end_count": 10,
    "end_date": null,
    "exceptions": ["2026-04-20"]
  }
}
```

**Behavior:**
- `expandRecurrence(event, rangeStart, rangeEnd)` generates virtual instances within the visible range
- Each instance carries `_isRecurrenceInstance: true`, `_recurrenceParentId`, `_recurrenceDate`
- Clicking any instance opens the base event for editing
- Exception dates skip specific occurrences
- Safety limit: 500 instances max per expansion

## Keyboard Shortcuts (updated)

All previous shortcuts plus:
- `3`: N-day view
- `m`: Month view
- Navigation adapts per view: month navigates by month, N-day by N days

## Phase 1 Status: COMPLETE

All Phase 1 features implemented:
- [x] Project scaffold
- [x] Storage layer (init, atomic writes, locking, trash, high-level wrappers)
- [x] State store (reactive subscribe/set, batch updates)
- [x] time-calc.js + 20 tests
- [x] overlap.js + 9 tests
- [x] recurrence.js + 12 tests
- [x] Core UI (time grid, day column, event block)
- [x] Week view + day view + N-day view + month view
- [x] Header bar (date nav, view switcher with Day/3-Day/Week/Month)
- [x] Event dialog (create/edit/copy, 2-of-3, color picker, group selector, recurrence)
- [x] Custom time picker (keyboard-navigable, digit entry, scroll wheel)
- [x] Color picker (hex, palette, recent, native, inherit)
- [x] Group panel (tree, visibility toggles, create/edit/delete)
- [x] Drag interaction (move, resize top/bottom, 15-min snap, cross-day)
- [x] Sync notification banner
- [x] Responsive sidebar collapse
- [x] Keyboard shortcut system (34 actions, customization dialog, persistent overrides)
- [x] Event selection (keyboard navigation, visual highlight, all segments)
- [x] Break event splitting (segments with connectors, correct overlap columns)
- [x] Recurrence engine (daily/weekly/monthly/yearly, interval, exceptions, UI)

## Phase 2 (partially done, remaining items)

- [ ] Saved views (custom view configurations)
- [ ] Python CLI
- [ ] Config file (default timezone)
- [ ] E2E tests with Playwright

## Future Phases

**Phase 3**: Android via Capacitor, mobile touch interactions, reminders/notifications (platform-abstracted API: notify-send on Linux, native on Android)

**Phase 4**: PowerPoint-style event grouping, week start / day order / free-scroll settings

**Phase 5**: Google Calendar read-only subscription, file attachments, sync conflict resolution, per-year file splitting

## Verification (updated)

1. `npm test` -- 41 unit tests pass (time-calc: 20, overlap: 9, recurrence: 12)
2. `npm start` -- Electron opens the app window
3. Create a group via "+" (inline input), edit via gear icon or name click
4. Change group color via dot click or edit dialog
5. Create an event, verify color inherits from group
6. Switch 2-of-3 radio -- only 2 fields show, duration as h+m picker
7. **Custom time picker**: click segments, arrow up/down adjusts, Shift for x5, Ctrl for x15, type digits
8. Mark event as "Break event", verify it splits overlapping duration-defined events
9. **Recurrence**: set event to repeat daily/weekly, verify instances appear on subsequent days
10. **Recurrence**: set weekly with specific days, verify correct days show instances
11. Keyboard: `j`/`k` to navigate events, `Enter` to edit, `Delete` to trash
12. Keyboard: `Shift+ArrowDown` to move selected event later
13. `Shift+?` opens/closes shortcuts dialog, arrow keys scroll the list
14. `b` toggles sidebar on desktop
15. `ArrowLeft`/`ArrowRight` navigate by view unit, `d`/`w`/`m`/`3` switch views
16. **Month view**: shows event dots/labels, click day navigates to day view
17. **N-day view**: shows 3 day columns, navigation moves by 3 days
18. Toggle group visibility, verify events hide/show
19. Drag event to different day in week view
20. Drag event and release in place -- no edit dialog opens
21. Click empty all-day row -- creates all-day event
22. **Copy button**: open event, click Copy, verify duplicate created
23. **Discard confirmation**: modify event dialog, press Escape, confirm "Discard?" appears
24. Sync banner: edit data file externally, banner appears; save via app, no banner
