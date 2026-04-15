# Calendar App -- Implementation Plan (Plan F)

See also: `guidelines` (persistent design principles), `plan` (original feature spec).

## What changed since Plan E

1. **Current-day indicator.** `Shift+Arrow` day navigation now highlights the selected day in week/N-day views (header background tint, column background tint, weekday label accent color). "Today" button (`t`) resets to today.
2. **Break event visual distinction.** Break events now have a dark dashed outline (`rgba(0,0,0,0.6)`). Segment edges touching breaks have dashed borders too — clear visual separation even with same-colored events.
3. **Month view modes.** Toggle bar at top: "All Events" vs "All-Day Only". Mode persists in state. Month view also now uses `getVisibleEvents()` for recurrence expansion and shows current-day highlight.
4. **Uncertain/maybe events.** New `uncertain: true` flag. SVG turbulence filter creates wobbly/cloudy edges + dashed border. Checkbox in event dialog under "Modifiers" section at bottom.
5. **Background/theme events.** New `background: true` flag. Renders at 35% opacity with dotted border-left. For "5 hours of focus on chores" type events. Checkbox in event dialog.
6. **Search feature.** Search panel at top of sidebar with live results (updates on each keystroke). Results show colored dot + highlighted title + date. Matching events get animated yellow outline in the calendar view. Click result navigates to event's date + opens editor. Keyboard shortcut: `/`. Escape clears search. Searches title and description.

## Architecture

Same as Plan E. Electron (PC) + Capacitor (Android, later). Storage abstraction. No server.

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
        week.js          day.js           nday.js            month.js
      components/
        time-grid.js     day-column.js    event-block.js
        event-dialog.js  color-picker.js  group-panel.js
        header-bar.js    shortcuts-dialog.js  time-picker.js
        search-panel.js
      interaction/
        drag.js
      util/
        date.js          time-calc.js     overlap.js         dom.js
        recurrence.js

  test/
    time-calc.test.js    overlap.test.js  recurrence.test.js

  data/
    events.json          groups.json      settings.json
    deleted/
      events.json        groups.json
```

## Event Schema (updated)

```json
{
  "id": "uuid",
  "title": "Study #physics",
  "group_id": "uuid",
  "start": "2026-04-12T09:00",
  "end": "2026-04-12T13:00",
  "duration_minutes": 240,
  "defined_by": ["start", "duration"],
  "start_tz": null, "end_tz": null,
  "all_day": false,
  "color": null,
  "description": "Review chapter 5 #exam-prep",
  "location": null,
  "web_link": null,
  "reminders": null,
  "recurrence": { "type": "weekly", "interval": 1, "days_of_week": [0,2,4], "end_type": "never", "exceptions": [] },
  "group_event_id": null,
  "is_break": false,
  "uncertain": false,
  "background": false,
  "multi_day_display": "inline",
  "created_at": "...", "updated_at": "..."
}
```

## Keyboard Shortcuts (36 actions)

**Navigation**: today (`t`), prev/next view unit (`ArrowLeft`/`ArrowRight`, `h`/`l`), prev/next day (`Shift+Arrow`, `Shift+H`/`Shift+L`)

**Views**: day (`d`), N-day (`3`), week (`w`), month (`m`)

**Event Navigation**: next/prev (`ArrowDown`/`ArrowUp`, `j`/`k`), deselect (`Escape`)

**Event Actions**: create (`c`, `n`), edit (`Enter`, `e`), delete (`Delete`, `Backspace`), duplicate (`Ctrl+d`)

**Quick Edit**: move later/earlier (`Shift+ArrowDown`/`Up`), extend/shrink end (`Ctrl+Arrow`), extend/shrink start (`Ctrl+Shift+Arrow`), move to next/prev day (`Ctrl+ArrowRight`/`Left`)

**Quick Edit Fine** (5 min): same actions, no defaults assigned

**UI**: toggle sidebar (`b`), shortcuts dialog (`Shift+?`, `Ctrl+/`), search (`/`), refresh (`r`)

## Phase 1: COMPLETE

All Phase 1 features delivered.

## Phase 2 Status

**Done:**
- [x] Recurrence engine (daily/weekly/monthly/yearly, interval, days_of_week, end conditions, exceptions, 12 tests)
- [x] Month view (grid, event indicators, all-day/all-events mode toggle, recurrence expansion)
- [x] N-day view (configurable day count, default 3, anchored to currentDate)
- [x] Custom time-picker (keyboard-navigable, digit entry, scroll wheel, arrow/shift/ctrl modifiers)

**Done (beyond original Phase 2 scope):**
- [x] Search (live sidebar search, result highlighting, keyboard shortcut)
- [x] Uncertain/maybe event modifier (SVG wobbly filter)
- [x] Background/theme event modifier (transparent overlay)
- [x] Break event visual borders (dark dashed outline for break/segment boundaries)
- [x] Current-day visual indicator (column tint + header highlight)
- [x] Event copy button (in edit dialog)
- [x] Discard confirmation (on Escape/Cancel when form has changes)
- [x] All-segment selection highlight (split events)

**Remaining Phase 2:**
- [ ] Saved views (custom view configurations)
- [ ] Python CLI (read/write same JSON files)
- [ ] Config file (default timezone, auto-detection)
- [ ] E2E tests with Playwright

## Planned Features

### Tags System (needs design refinement)

**Concept:** Hash-tag style labeling in event titles and descriptions. `#physics`, `#exam-prep`, etc.

**Extraction:** Parse `#word` patterns from title and description at render time (not stored separately -- tags are derived from text content).

**Sidebar section:** Below groups, a "Tags" section listing all discovered tags with:
- Visibility toggles (hide/show events with a tag)
- Highlight mode (add a colored border/glow to events with a tag)
- Tag count

**Filtering:** Tags interact with group visibility -- an event is shown if its group is visible AND none of its tags are hidden (or: any of its highlighted tags match).

**UI:** Clicking a tag in the sidebar could filter to only events with that tag, or toggle highlight.

### Phase 3: Android + Mobile

- Capacitor build with swapped storage backend
- Touch interactions (long-press for context menu, swipe for day navigation)
- Reminders/notifications (platform-abstracted: `notify-send` on Linux, native on Android)

### Phase 4: Advanced Grouping + Settings

- PowerPoint-style event grouping (linked events that move together)
- Week start day / day order / free-scroll settings
- Configurable N-day count (currently hardcoded to 3)

### Phase 5: Integration + Scale

- Google Calendar read-only subscription
- File attachments
- Sync conflict resolution (Jupyter-style "choose disk or current")
- Per-year file splitting for large datasets

## Verification (updated)

1. `npm test` -- 41 unit tests pass (time-calc: 20, overlap: 9, recurrence: 12)
2. `npm start` -- Electron opens the app window
3. `Shift+ArrowRight` in week view -- current day column highlights
4. `t` -- returns to today, highlight moves to today's column
5. Break event next to same-colored split segment -- dark dashed border visible
6. Month view -- "All Events" / "All-Day Only" toggle works
7. Month view -- click day navigates to day view
8. Create event, check "Uncertain" -- event has wobbly edges
9. Create event, check "Background" -- event is transparent
10. Set recurrence to daily -- instances appear on subsequent days
11. `/` opens search, type query -- results appear live, matching events glow yellow
12. Click search result -- navigates to event date and opens editor
13. Escape in search -- clears query and highlights
14. `3` switches to 3-day view, `m` to month, `d` to day, `w` to week
15. Custom time picker -- click segments, arrow keys adjust, type digits
16. Copy button in edit dialog -- creates duplicate
17. Escape in edit dialog with changes -- "Discard?" confirmation
18. All segments of split event highlighted when selected
