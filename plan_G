# Calendorio -- Implementation Plan (Plan G)

See also: `guidelines` (persistent design principles), `plan` (original feature spec).

## What changed since Plan F

### Refactoring (code quality pass)

1. **Shared color utilities.** Extracted `getContrastColor()`, `darken()`, and `DEFAULT_COLOR` constant into `util/color.js`. Removed duplicates from `event-block.js` and `month.js`. Replaced all hardcoded `'#4a9eff'` with `DEFAULT_COLOR`.

2. **Shared time-grid view factory.** Created `views/time-grid-view.js` with `createTimeGridView(container, config, callbacks)`. Week, N-day, and day views are now thin wrappers (~20 lines each) that provide:
   - `getDays(anchorDate, settings)` -- how to compute the day range
   - `getCornerLabel(anchorDate, settings)` -- gutter corner text (e.g. "W14", "3d")
   - `getTitle(anchorDate, days)` -- header bar title
   This eliminated ~180 lines of duplicated rendering code.

3. **Shared modal manager.** Created `components/modal.js` with `openModal(opts)`. Handles overlay show/hide, Escape, overlay-click-to-close, draggable title, and `onBeforeClose` for discard confirmation. Used by event dialog, group dialog, and shortcuts dialog.

4. **Event dialog decomposition.** Broke the 555-line `showEventDialog` into focused functions:
   - `buildFormData()` -- initialize form values from event or defaults
   - `buildCheckbox()` -- reusable checkbox row builder
   - `buildTimeFields()` -- time picker inputs based on defined_by
   - `buildRecurrenceUI()` -- recurrence type/interval/days/end-condition
   - `buildModifiersSection()` -- uncertain + background checkboxes
   - `buildActions()` -- save/delete/copy/cancel buttons
   - `collectFormValues()` -- gather all form inputs into event data
   - `validateFormValues()` -- input validation before save
   - `snapshotForm()` -- change detection for discard confirmation

5. **Dead code removal.** Views no longer export unused `render`. Removed duplicate imports.

6. **Input validation.** Event save now validates: required time fields based on defined_by, start < end when both present, positive duration, valid recurrence interval/count/end-date. Shows inline error message that auto-dismisses after 4 seconds.

### New features

7. **Configurable N-day count.** Number input in the header bar inside the N-day button. Change it to 1-14, persisted to `settings.nday_count`. View updates immediately. Keyboard/scroll events don't leak through the input.

8. **Right-click context menu.** On events: Edit, Duplicate, Delete. On empty time slots: New event here, New all-day event. Styled popup with separator support, auto-positioned to fit viewport, closes on outside click or Escape.

9. **Enhanced keyboard navigation.** Tab/Shift+Tab cycles through events on the same day. Selected event auto-scrolls into view.

10. **Today line in gutter.** Red time badge in the time gutter showing current time (e.g. "14:35"). Updates every minute. Only shown when today is visible in the current view.

## Architecture

Same as Plan F. Electron (PC) + Capacitor (Android, later). Storage abstraction. No server.

## Current Project Structure

```
calendar-app/
  package.json          main.js          preload.js        vitest.config.js

  frontend/
    index.html            (+ SVG filter for wobbly edges)
    css/
      main.css          calendar.css     components.css     mobile.css
    js/
      app.js            storage.js       state.js           keyboard.js
      views/
        time-grid-view.js   (NEW: shared factory)
        week.js             (thin wrapper)
        day.js              (thin wrapper)
        nday.js             (thin wrapper)
        month.js
      components/
        modal.js            (NEW: shared modal manager)
        context-menu.js     (NEW: right-click menu)
        time-grid.js     day-column.js    event-block.js
        event-dialog.js  color-picker.js  group-panel.js
        header-bar.js    shortcuts-dialog.js  time-picker.js
        search-panel.js
      interaction/
        drag.js
      util/
        color.js            (NEW: getContrastColor, darken, DEFAULT_COLOR)
        date.js          time-calc.js     overlap.js         dom.js
        recurrence.js

  test/
    time-calc.test.js    overlap.test.js  recurrence.test.js

  data/
    events.json          groups.json      settings.json
    deleted/
      events.json        groups.json
```

## Keyboard Shortcuts (38 actions, +2 new)

Same as Plan F, plus:
- **Tab**: Next event (same day)
- **Shift+Tab**: Previous event (same day)

## Phase 1: COMPLETE

All Phase 1 features delivered.

## Phase 2 Status

**Done:**
- [x] Recurrence engine (daily/weekly/monthly/yearly, interval, days_of_week, end conditions, exceptions, 12 tests)
- [x] Month view (grid, event indicators, all-day/all-events mode toggle, recurrence expansion)
- [x] N-day view (configurable day count, 1-14, anchored to currentDate, persisted)
- [x] Custom time-picker (keyboard-navigable, digit entry, scroll wheel, arrow/shift/ctrl modifiers)

**Done (beyond original Phase 2 scope):**
- [x] Search (live sidebar search, result highlighting, regex toggle)
- [x] Uncertain/maybe event modifier (SVG wobbly filter)
- [x] Background/theme event modifier (transparent overlay)
- [x] Break event visual borders (dark dashed outline for break/segment boundaries)
- [x] Current-day visual indicator (column tint + header highlight)
- [x] Event copy button (in edit dialog)
- [x] Discard confirmation (on Escape/Cancel when form has changes)
- [x] All-segment selection highlight (split events)
- [x] Right-click context menu (event: edit/duplicate/delete, slot: new event)
- [x] Enhanced keyboard navigation (Tab same-day cycling, scroll-into-view)
- [x] Today line in time gutter (red badge with current time)
- [x] Input validation (time fields, recurrence rules)
- [x] Code refactoring (shared view factory, modal manager, color utilities, event dialog decomposition)

**Remaining Phase 2:**
- [ ] Saved views (custom view configurations)
- [ ] Python CLI (read/write same JSON files)
- [ ] Config file (default timezone, auto-detection)

## Implementation Order

### Now (implement next)

1. **Trash view** -- Panel showing soft-deleted events/groups from `deleted/`. Actions: restore, permanently delete. Accessible from sidebar.
2. **Settings dialog** -- UI for settings.json: week start day, time format (12h/24h), day start hour, quick edit step, N-day count. Save writes to storage.
3. **Saved views** -- Custom view configurations (e.g. "Work week" = Mon-Fri 5-day, "Planning" = month view starting Sunday).
4. **Python CLI** -- Read/write same JSON files. Add, list, edit, delete events from the terminal.
5. **Config file** -- Default timezone auto-detection, data directory path.

### Later (in this order)

6. **Advanced grouping** -- PowerPoint-style linked events that move together. Week start day / day order / free-scroll settings.
7. **Tags system** -- Hash-tag parsing from title/description, sidebar section with toggles, highlight mode.
8. **Calendar/account selector + Gmail integration** -- Event dialog gets "Calendar" dropdown (Local, Gmail A, Gmail B). Google Calendar read-only subscription. Data model gains `calendar_id`. Storage abstraction routes to correct backend.
9. **Android + Mobile** -- Capacitor build, touch interactions (long-press, swipe), reminders/notifications (notify-send on Linux, native on Android).
10. **E2E tests** -- Playwright + Electron. Covers all views, dialogs, drag, sync banner.

## Verification (updated)

1. `npm test` -- 41 unit tests pass (time-calc: 20, overlap: 9, recurrence: 12)
2. `npm start` -- Electron opens, all views work
3. Right-click on event -- context menu with Edit, Duplicate, Delete
4. Right-click on empty slot -- "New event here" at correct time
5. Click N-day count input, change to 5 -- view updates to 5 columns
6. Tab key -- cycles through events on the same day
7. Time gutter shows red current-time badge (e.g. "14:35")
8. Save event with end before start -- validation error shows
9. Save event with empty duration (duration mode) -- validation error shows
10. All existing features from Plan F verification still work
