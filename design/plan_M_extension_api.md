# Plan M — Extension API Cleanup

## Goal
Tighten the extension API: close leaky abstractions, remove dead surface area, add missing methods so shipped extensions don't bypass the API.

## Changes

### 1. Remove static `addContextMenuItem`
No shipped extension uses it — all use the dynamic `contextMenu:opening` bus event. Remove the method from the API, the export from `context-menu-handler.js`, and the `extraItems` iteration in the rendering functions.

**Files:** `core/extensions.js`, `core/context-menu-handler.js`

### 2. Expose missing API methods
Add to the `calendar` API object:
- `restoreEvent(id)` — currently only accessible via direct `storage` import (used by `undo.js`)
- `selectEvent(id, opts)` — currently imported directly by `search_panel.js`
- `showEventDialog(event, overrides, onSave)` — currently imported directly by `search_panel.js` and `templates.js`
- `updateEventExtData(id, namespace, data)` — safe `extra_data` merge helper (new)

**Files:** `core/extensions.js`

### 3. Return unsubscribe from `calendar.on()`
The bus already returns an unsubscribe function. Just pass it through in the API wrapper.

**Files:** `core/extensions.js`

### 4. Remove `startWatching()` from API
Auto-start file watching in `app.js` init. The `refresh_watcher` extension only needs to register its callback via `onExternalChange`.

**Files:** `core/extensions.js`, `app.js`, `extensions/refresh_watcher.js`

### 5. Update shipped extensions to use the API
Remove direct core imports and use `calendar.*` methods instead:
- `undo.js`: replace `import { storage } from '../storage.js'` → use `calendar.addEvent/updateEvent/deleteEvent/restoreEvent`
- `search_panel.js`: replace `import { selectEvent }` and `import { showEventDialog }` → use `calendar.selectEvent/showEventDialog`
- `templates.js`: replace `import { showEventDialog }` → use `calendar.showEventDialog`

**Files:** `extensions/undo.js`, `extensions/search_panel.js`, `extensions/templates.js`

### 6. Update design docs
Update `extensions_API.md` to reflect the changes.

**Files:** `design/extensions_API.md`
