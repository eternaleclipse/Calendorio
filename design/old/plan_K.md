# Calendar App — Session 11 Plan

## Context

This plan captures Session 11 bug fixes and features.
Reference: `design/request_2026.04.17_11.30.md`

---

## Bug Fixes

### B1 — Ctrl+p / Ctrl+f / Ctrl+g do nothing (keyboard init order)

**Root cause:** `keyboard.init()` is called before extensions load. Extensions register actions after init, so their shortcuts never get into `comboToActions`.

**Fix:** Added `initialized` flag to `keyboard.js`. `registerAction()` now calls `rebuildLookup()` if already initialized.

**File:** `frontend/js/keyboard.js`

---

### B2 — Search panel not mounting

**Root cause:** `search_panel.js` called `createSearchPanel({ onEventClick })` — passing the callbacks as the first argument (which should be an HTML container element). This caused `container.appendChild(wrapper)` to throw. The extension failed silently, `_searchPanel` remained null, and Ctrl+P/Ctrl+F did nothing.

**Fix:** Extension now creates a `wrapper = document.createElement('div')`, passes it as the container argument, and calls `calendar.registerSidebarPanel(wrapper)` with the DOM element.

**File:** `frontend/js/extensions/search_panel.js`

---

### B3 — "Show only time" removes title from 1st split segment

**Root cause:** `buildBlockContent` condition `!event._isSegment || breakDisplay === 'title'` excluded all segments (including the first) in 'time' mode.

**Fix:** Added `|| event._segmentIndex === 0` so the first segment always shows the title.

**File:** `frontend/js/components/event-block.js`

---

### B4 — All-day event selection bumps scroll to 00:00

**Root cause:** `updateSelectionVisuals` tried to auto-scroll to the selected event. For all-day events in the sticky header, `getOffsetFromContainer` returned ~0, making `calContainer.scrollTop = 0 - stickyHeight - 4` (negative, clamped to 0).

**Fix:** Early return in `updateSelectionVisuals` when the selected event is `all_day`.

**File:** `frontend/js/core/selection.js`

---

### B5 — Delete key leaves no event selected

**Fix:** After deletion, find the next (or previous if last) event in the sorted list and select it.

**File:** `frontend/js/actions/event-actions.js`

---

### B6 — Undo: "copy to tomorrow" only deletes one event

**Root cause (best theory):** `event:willDelete` handler in undo.js was not gated by `skipRecording`. During undo, it set `pendingDelete` spuriously for each deletion, potentially interfering with the second delete operation.

**Fix:** Added `if (skipRecording) return;` to both `event:willDelete` and `event:willUpdate` handlers in undo.js.

**File:** `frontend/js/extensions/undo.js`

---

## Features

### F1 — Swap arrow key defaults for view navigation

- `nav.prev` (shift view): `ArrowLeft` → `Shift+ArrowLeft`
- `nav.next` (shift view): `ArrowRight` → `Shift+ArrowRight`
- `nav.prev-day` (select prev day): `Shift+ArrowLeft` → `ArrowLeft`
- `nav.next-day` (select next day): `Shift+ArrowRight` → `ArrowRight`

**File:** `frontend/js/actions/navigation.js`

---

### F2 — Confirm-on-delete setting

New boolean setting `confirm_delete` (default: false). When true, a `window.confirm()` prompt appears before deleting via the Delete key.

**Files:** `frontend/js/components/settings-dialog.js`, `frontend/js/actions/event-actions.js`

---

### F3 — Space always creates event on current day

Removed `if (state.get('selectedEventId')) return;` guard from `event.create-on-day`. Space now always opens the create dialog on the current day.

**File:** `frontend/js/actions/event-actions.js`

---

### F4 — Ctrl+j/k scroll shortcuts

New actions `view.scroll-down` (Ctrl+j) and `view.scroll-up` (Ctrl+k) scroll `#calendar-container` by 200px.

**File:** `frontend/js/actions/event-actions.js`

---

### F5 — Duration minute rollover (01:59 + up → 02:00)

Duration minutes input no longer has `max="59"`. Custom `keydown` handler: pressing up on 59 wraps to 0 and increments hours; pressing down on 0 wraps to 59 and decrements hours.

**File:** `frontend/js/components/event-dialog.js`

---

### F6 — Keyboard shortcuts in separate file

Shortcuts are now stored in `keyboard_shortcuts.json` (in the data directory) instead of inside `settings.json`. Backward-compatible: if `keyboard_shortcuts.json` is empty/missing, falls back to `settings.keyboard_shortcuts`.

**Files:**
- `frontend/js/consts.js` — added `keyboardShortcuts` to DATA_FILES
- `frontend/js/storage/loaders.js` — added `loadKeyboardShortcuts`, `saveKeyboardShortcuts`
- `frontend/js/storage.js` — exposed new functions
- `frontend/js/app.js` — loads from new file (with fallback)
- `frontend/js/components/shortcuts-dialog.js` — saves to new file
- `calendar-app/utils/consts.js` — added `keyboard_shortcuts.json` to SEED_FILES

---

### F7 — `--list-files` CLI argument

When Calendorio is started with `--list-files`, it prints paths to all important data files and exits without opening a window.

**File:** `calendar-app/main.js`

---

## Already Implemented (verified this session)

- Extensions tab in Settings — already visible
- Hamburger menu in edit dialog — already there (⋮ button in title bar)
- Menu key (ContextMenu) opens right-click menu — registered as `event.context-menu` action with default `ContextMenu`
- Shift+right/left selects first event on that day — `selectFirstEventOnDay` already in place
- `nav.prev-day` / `nav.next-day` call `selectFirstEventOnDay`

---

## Items Not Implemented (deferred)

- `--list-shortcuts` argv — requires either a static list of defaults or headless app init; deferred
- `--list-files` only shows paths, not shortcuts file (shortcuts file is now `keyboard_shortcuts.json` in data dir)
