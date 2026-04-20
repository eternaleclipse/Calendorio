# Phase 1A — Review and Test

**Read `base.md` first.** This document is used AFTER completing all Phase 1 features. It guides a thorough review, manual testing, and the introduction of automated tests before bumping to v0.2.0.

---

## Manual Testing Checklist

Test every scenario below. Mark failures for investigation.

### A. Menu System (from 1.4)

- [ ] **Context menu**: Right-click event → ↓↓ Enter → correct action fires
- [ ] **Context menu**: Right-click empty slot → menu opens at correct position
- [ ] **Context menu**: Escape closes menu, click outside closes menu
- [ ] **Context menu**: Separators are skipped by arrow keys
- [ ] **Command palette**: Ctrl+Shift+P → type partial name → ↓ Enter → action fires
- [ ] **Command palette**: Goto date mode (`:DD/MM`) navigates correctly
- [ ] **Command palette**: Escape closes palette
- [ ] **Trash panel**: Open trash → ↓↓ → Enter restores correct item
- [ ] **Trash panel**: Keyboard delete on focused item permanently deletes
- [ ] **All menus**: Mouse interaction still works alongside keyboard
- [ ] **All menus**: No keyboard shortcut leaks through when menu is open

### B. Settings (from 1.1)

- [ ] **Tabs**: Switching tabs doesn't cause layout jump (tab bar stays put)
- [ ] **Tabs**: All settings present in appropriate tabs
- [ ] **Sections**: Each section header is clickable → toggles collapse
- [ ] **Sections**: Collapsed sections hide their content
- [ ] **Sections**: Keyboard: focus header, Enter/Space toggles
- [ ] **Per-extension settings**: Extension with registered settings shows controls
- [ ] **Per-extension settings**: Change value → save → reopen → value persisted
- [ ] **Per-extension settings**: Extension without registered settings shows name + status only
- [ ] **Migration**: Old flat settings file → app boots correctly → settings accessible
- [ ] **Validation**: Invalid number input → clamped to valid range on save
- [ ] **All existing settings**: Every setting from the pre-refactor version still works
- [ ] **Ctrl+,**: Opens settings. Press again → closes.

### C. Extension Architecture + Rename (from 1.3)

- [ ] **Rename verification**: Create event → assign to calendar → shows calendar name correctly
- [ ] **Rename verification**: Calendar panel shows hierarchy correctly
- [ ] **Rename verification**: Delete calendar → events are orphaned (no crash)
- [ ] **Rename verification**: Undo calendar delete → events re-associate
- [ ] **Rename verification**: Bus events emit `calendar:created` etc. (check logs)
- [ ] **Data migration**: App boots with old `groups.json` → automatically migrates to `calendars.json`
- [ ] **Dependencies**: Extension with declared deps loads after its deps
- [ ] **Dependencies**: Circular dependency → clear error in toast + console (no hang)
- [ ] **Dependencies**: Missing dependency → warning, extension still loads
- [ ] **Core/Base split**: All core extensions load (undo, navigation, etc.)
- [ ] **Core/Base split**: All base extensions load (command palette, templates, etc.)
- [ ] **Trash extension**: Open trash dialog, navigate with keyboard, restore item
- [ ] **Trash extension**: Permanent delete from trash
- [ ] **Trash extension**: Undo after restore
- [ ] **User extensions**: Set path in settings → restart → extension from that dir loads

### D. Multi-Event Handling (from 1.2)

- [ ] **Alt+↓**: Selects next event AND adds to multi-selection
- [ ] **Alt+↑**: Selects previous event AND adds to multi-selection
- [ ] **Alt+Space**: Toggles current event in/out of selection
- [ ] **Ctrl+Click**: Still works for mouse multi-select
- [ ] **Visual**: Multi-selected events have distinct highlight
- [ ] **Right-click multi-selection**: Shows bulk menu (Group, Mass Edit, Delete All)
- [ ] **Right-click single**: Normal menu when only one selected
- [ ] **Ctrl+G**: Groups selected events → visual indicator appears
- [ ] **Drag grouped event**: All siblings move together
- [ ] **Ctrl+Shift+G**: Ungroups → drag only moves the one event
- [ ] **Undo group**: Restores individual events
- [ ] **Search → Ctrl+Enter**: All search results become multi-selected
- [ ] **Mass Edit → Shift time**: All events shift by specified amount
- [ ] **Mass Edit → Move to calendar**: All events change calendar assignment
- [ ] **Mass Edit → Toggle flag**: Toggles all-day/break/uncertain/background on all
- [ ] **Mass Edit → Delete all**: Confirmation → all deleted → undo restores all
- [ ] **Mass Edit undo**: Ctrl+Z undoes entire mass-edit as one operation

### E. Regression Tests (entire app)

#### Core Event Operations
- [ ] Create event (click empty space, press Space, press C)
- [ ] Edit event (click, Enter, double-click)
- [ ] Delete event (Delete key, right-click → Delete)
- [ ] Event respects defined-by mode (start+duration, start+end, end+duration)
- [ ] Break events split duration-defined events correctly
- [ ] All-day events display in all-day row
- [ ] Multi-day events span correctly

#### Views
- [ ] Day view: single column, events render, all-day row works
- [ ] N-day view: correct number of columns, navigation works
- [ ] Week view: 7 columns, week start day respected
- [ ] Month view: grid correct, "All Events" / "All-Day Only" toggle
- [ ] View switching: d/3/w/m shortcuts all work
- [ ] Navigation: ←/→ for day, Shift+←/→ for period

#### Search
- [ ] Fuzzy search finds partial matches
- [ ] Scope toggles work (title, description, date, calendar, trash)
- [ ] Date range filter works
- [ ] Navigate to search result selects it in the view
- [ ] Right-click on search result shows context menu

#### Undo/Redo
- [ ] Hard undo (Ctrl+Z) reverts last data change
- [ ] Redo (Ctrl+Y) re-applies
- [ ] Soft undo (Ctrl+U) includes navigation
- [ ] Age prompt fires for old actions (if threshold exceeded)
- [ ] Header buttons for undo/redo work

#### Recurring Events
- [ ] Create recurring event → instances expand
- [ ] Placeholders (%d, {{week_number}}, etc.) resolve correctly
- [ ] Split occurrence (delete this, stand alone, from here forward)
- [ ] Undo split restores original series

#### Templates
- [ ] Save event as template
- [ ] Apply template from context menu
- [ ] Save day/week as template

#### Keyboard System
- [ ] All registered shortcuts fire their actions
- [ ] No shortcut collisions (check via `getCollisions()` in console)
- [ ] Shortcuts customizable in shortcuts dialog
- [ ] Command palette (Ctrl+Shift+P) lists all actions
- [ ] Chord shortcuts work (e.g., Ctrl+B then T for search scope)

#### Platform
- [ ] File watching: modify data externally → notification banner appears
- [ ] Reminders: create event with reminder → notification fires at correct time
- [ ] Drag: move event, resize top/bottom edges, cross-day drag

---

## Code Review Priorities

After all features pass testing, review the code for:

1. **Dead code elimination** — verify the files listed in `base.md` are removed, plus any new dead code from refactors
2. **Bus event consistency** — every emitted event is documented in `extensions_API.md`
3. **Settings migration** — old data files handled gracefully on first boot
4. **Extension isolation** — no cross-extension imports, all communication through bus/API
5. **Shortcut collisions** — run `getCollisions()` after all extensions load; zero collisions
6. **CSS class consistency** — new components use existing naming patterns (BEM-ish, no conflicts)
7. **Console cleanliness** — no warnings or errors on normal operation

---

## Test Introduction

### Unit Tests (vitest)

Priority test targets (pure functions, easy to test):

- **NavigableList**: wrap/no-wrap behavior, setItems, focus management
- **Settings migration**: old format → new format conversion
- **Extension dependency resolution**: topological sort, cycle detection, missing deps
- **Rename migration**: groups.json → calendars.json file handling
- **Time calculations** (already has `time-calc.test.js` — extend coverage)
- **Recurrence expansion** (already has `recurrence.test.js` — extend coverage)
- **Placeholder evaluation** (already has `placeholders.test.js` — extend coverage)

### Integration Tests (Playwright + Electron)

Consider adding a Playwright test suite that:

1. Boots the app in Electron
2. Creates an event (verifies it appears)
3. Edits the event (verifies changes persist)
4. Deletes the event (verifies it's in trash)
5. Undoes (verifies it's restored)
6. Switches views (verifies no crash)
7. Opens settings/shortcuts/trash (verifies dialogs open and close)

This single test catches the most common class of breakage: import path errors, missing bus events, broken state updates.

### Running Tests

Follow project conventions for running tests (check `package.json` scripts). Don't run tests autonomously in production data — use isolated test fixtures.

---

## Version Bump

After all tests pass and code review is complete:

- Bump `APP_VERSION` to `'0.2.0'` in `shared/consts.js`
- Commit: `"Session %d: bump version to 0.2.0"`
- Consider tagging: `git tag v0.2.0`
