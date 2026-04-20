# Calendar App — Session 12 Plan

## Context

This plan captures Session 12 bug fixes and features.
Reference: `design/request_2026.04.17_14.50.md`

---

## Bug Fixes

### B1 — Search panel not shown / Ctrl+F / Ctrl+P do nothing

**Root cause:** `search_panel` extension was missing from the default `extensions.json` SEED_FILES. Extensions are loaded from `extensions.json` at startup.

**Fix:**
1. `calendar-app/utils/consts.js`: Add `search_panel` to the SEED_FILES extensions list.
2. `calendar-app/preload.js`: After loading `extensions.json`, migrate it to add `search_panel` if not present; save the updated file.

---

### B2 — Last field in edit-event dialog hidden behind action bar

**Root cause:** `.modal` uses `overflow-y: auto; padding: 24px`. `.modal-actions` uses `position: sticky; bottom: -24px; margin-bottom: -24px`. When scrolled to bottom, sticky action bar overlaps last content.

**Fix:** Restructure modal to use flex-column layout with a scrollable `.modal-body` area and a non-sticky `.modal-actions` footer.
- `frontend/css/components/modal.css`: `.modal` → flex column, no padding-bottom; add `.modal-body`; remove sticky from `.modal-actions`.
- `frontend/js/components/modal.js`: Create `body = el('div', { class: 'modal-body' })`, insert into modal, return `body` in addition to existing return.
- All dialog callers: use `body.appendChild(...)` for content (not `.modal-actions`):
  - `event-dialog.js`, `shortcuts-dialog.js`, `settings-dialog.js`, `trash-panel.js`, `group-dialog.js`

---

### B3 — Esc doesn't close context menu; loses hover selection

**Root cause:** `keyboard.js` registers `event.deselect` action for `Escape` in capture phase. When Escape is pressed while context menu is open, keyboard.js intercepts it first, calls `e.stopPropagation()`, and clears selection. Context menu's bubble-phase handler never fires.

**Fix:**
- `keyboard.js`: Add `if (isContextMenuOpen()) return;` check before processing shortcuts (imports `isContextMenuOpen` from `context-menu.js`). Also add `setExclusiveKeyHandler(fn)` mechanism.
- `context-menu.js`: Add item focus tracking (`focusedIdx`). Update `onKeyDown` to handle ArrowDown/Up/Enter for menu navigation. Add `.context-menu-item-focused` CSS class management.

Expected behavior:
- While context menu is open: Escape → closes menu only (selection preserved); ArrowUp/Down → navigate menu items; Enter → activate focused item.
- After menu closes: Escape → deselect event (normal behavior).

---

### B4 — Up/down moves event hover instead of context menu items

**Root cause:** Same as B3 — keyboard.js processes ArrowUp/ArrowDown while context menu is open.

**Fix:** Covered by B3 fix (keyboard.js returns early when context menu is open, context menu handles arrow keys).

---

### B5 — Esc during drag (move/resize) does nothing

**Root cause:** `drag.js` registers its keydown handler in bubble phase. `keyboard.js` runs in capture phase, handles Escape for `event.deselect`, and calls `e.stopPropagation()`. Drag's bubble handler never fires.

**Fix:**
- `keyboard.js`: Add `_exclusiveKeyHandler` variable and `setExclusiveKeyHandler(fn)` export. In `handleKeyDown`, call `_exclusiveKeyHandler` before normal processing.
- `drag.js`: Import `keyboard`. When drag starts, call `keyboard.setExclusiveKeyHandler(e => { if e.key==='Escape': cancel drag, return true; return false; })`. When drag ends (pointer up or cancel), call `keyboard.setExclusiveKeyHandler(null)`.

---

### B6 — After creating an event, it's not selected

**Root cause:** `buildActions` save handler calls `storage.addEvent(changes)` but doesn't use the returned event id.

**Fix:** `event-dialog.js`: Import `selectEvent`. In the save handler for new events, capture the returned event from `storage.addEvent(changes)`, then call `selectEvent(newEvent.id)` after `await onDone?.()`.

---

### B7 — Enter doesn't save-and-close shortcuts/trash dialogs

**Root cause:** Neither `shortcuts-dialog.js` nor `trash-panel.js` have an Enter-to-close handler.

**Fix:** Add Enter key handler in the `onKeyDown` option of `openModal` for both dialogs:
- `shortcuts-dialog.js`: If Enter is pressed and target is not BUTTON/INPUT/TEXTAREA/SELECT, and not capturing, call `close()`.
- `trash-panel.js`: If Enter is pressed and target is not BUTTON/INPUT/TEXTAREA/SELECT, call `close()`.

---

### B8 — Deleting an event doesn't update trash count in sidebar

**Root cause:** `reloadAndRefresh()` in `app.js` updates `events`, `groups`, and `settings` in state, but does NOT update `deletedEvents` or `deletedGroups`. Group panel's trash button reads `state.get('deletedEvents')`.

**Fix:**
- `app.js`: Add `deletedEvents: data.deletedEvents, deletedGroups: data.deletedGroups` to `state.batchSet(...)` in `reloadAndRefresh`.
- `group-panel.js`: Add `state.subscribe('deletedEvents', render)` and `state.subscribe('deletedGroups', render)` so the trash button text updates reactively.

---

## Features

### F1 — Ctrl+Shift+D: Copy event to another date

`event-actions.js`: Add `event.copy-to-date` action with default `Ctrl+Shift+D`. Handler:
1. Get selected event.
2. Prompt user for a date string (via `prompt()`).
3. Parse the date, compute the delta days from the original event start.
4. Create a copy of the event with adjusted start/end dates.
5. Open the edit dialog for the new event.

`context-menu-handler.js`: Add "Copy to another date" menu item in `handleEventContextMenu` (after "Duplicate"), using the same logic.

---

### F2 — Timezone selector in event dialog

`settings-dialog.js`: Add `show_timezone_selector` boolean setting (default: true), shown as a checkbox in General settings.

`event-dialog.js`:
- Add `start_tz` and `end_tz` to `formData` (null means "local default").
- In `buildTimeFields`, when `show_timezone_selector` is true, add a timezone `<select>` below each time picker (start or end, based on defined_by).
- The select has: an "-- default (Local TZ, +X)" option (value `""`), plus all IANA timezone names from `Intl.supportedValuesOf('timeZone')`.
- When timezone is null/empty, display as "default (America/New_York, +3)" (computed from system).
- Save `start_tz`/`end_tz` as part of `collectFormValues`.

---

## Already Implemented (skip)

- Drag.js already has `onKeyDown` handler for Escape — just needs priority fix (B5).
- Context menu already closes on Escape — just gets intercepted (B3).
