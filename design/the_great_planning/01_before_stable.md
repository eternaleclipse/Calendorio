# Phase 1 — Before Stable

**Read `base.md` first.** This document covers the four features required before calling the app "stable" (v0.2.0).

---

## Execution Order

These features build on each other. Implement in this order:

1. **Menu System Refactor** — creates shared patterns used by everything below
2. **Settings Overhaul** — uses new menu patterns for tabs/sections
3. **Extension Architecture + Rename** — restructures extension loading; renames "calendar groups" → "calendars"
4. **Multi-Event Handling** — uses NavigableList for mass-edit; benefits from clean naming

---

## 1. Menu System Refactor

### Summary

The codebase has duplicated keyboard navigation logic across context menus, command palette, trash panel, and shortcuts dialog. Each independently implements ↑↓/Enter/Esc handling with its own focus tracking. Extract a shared `NavigableList` component that handles this universally.

### Why Now

Every subsequent feature (settings sections, mass-edit dialog, extension settings, trash-as-extension) would need keyboard-navigable lists. Building the shared component first avoids accumulating more copies of the same logic.

### Sub-features

1. **Create NavigableList component**
   - A factory function (not a class) that takes a container element and options
   - Handles: ArrowUp/Down (with optional wrap), Enter to invoke, Escape to cancel/close
   - Manages `.focused` CSS class on items
   - Does NOT handle rendering — caller builds the DOM, NavigableList adds keyboard behavior
   - Options: `wrap` (boolean), `onSelect(index)`, `onCancel()`, `onFocusChange(index)`
   - Returns: `{ setItems(nodeList), setFocusedIndex(i), getFocusedIndex(), destroy() }`

2. **Refactor context menu** to use NavigableList
   - Replace the ~20 lines of manual focusedIdx/keydown/setFocus logic
   - Keep all existing behavior (positioning, click-outside-close, separator skipping)

3. **Refactor command palette** to use NavigableList
   - Replace manual selectedIdx and keyboard handling
   - Keep fuzzy filtering and goto-date mode

4. **Add keyboard navigation to trash panel**
   - Items in trash are currently click-only
   - Use NavigableList so users can arrow through deleted items and press Enter to restore

5. **Evaluate shortcuts dialog**
   - It uses ArrowUp/Down for scrolling, not item selection
   - May keep scroll behavior as-is — NavigableList is for selectable lists, not scrollable content
   - Decision: keep or convert (decide after researching the dialog's UX)

### Architecture Guidance

- The component should live alongside other UI primitives (think: same level as `modal.js`, `context-menu.js`)
- It should have zero dependencies on app state — pure DOM + keyboard behavior
- It should work in capture phase (like context menu currently does) to prevent shortcut conflicts when menus are open
- Consider: should it also handle type-to-search (filtering items by letter)? This would replace the manual search in command palette and shortcuts dialog. But start simple — add search later if needed.

### Starting Points

Research these to understand current patterns:
- The context menu's keyboard handler (look for `focusedIdx`, `setFocus`, keydown listener)
- The command palette's keyboard handler (look for `selectedIdx`, arrow handling)
- How modals handle keyboard events (the `onKeyDown` option in `openModal`)
- Whether the shortcuts dialog truly needs item selection or just scrolling

### New Keyboard Actions

None — this is infrastructure. It changes how existing menus work, not what actions are available.

### New Settings

None.

### Verification

- Context menu: right-click an event, press ↓↓↓ Enter — action fires on correct item
- Command palette: Ctrl+Shift+P, type partial action name, ↓↓ Enter — correct action fires
- Trash: open trash, press ↓ to focus first item, Enter to restore
- Escape closes all of the above
- No regressions in existing menu behavior (mouse still works, separators are skipped)
- make sure you didn't skip any menu. Make sure all menus in the app were covered.

---

## 2. Settings Overhaul

### Summary

The settings dialog is 670+ lines of flat manual DOM creation. Restructure it into a data-driven system with tabs, collapsible sections, and per-extension settings. Make the tab system generic enough for other future menus.

### Sub-features

1. **Generic tab support in modal**
   - Extend `openModal()` (or create a new wrapper) to support a `tabs` configuration
   - Tab bar is height-stable (fixed position, doesn't jump when content height changes)
   - A modal with a single tab doesn't show the tab bar (backward compatible)
   - This makes tabs available for any future menu that needs them

2. **Data-driven settings structure**
   - Replace the 670 lines of manual field creation with a declarative structure:
     ```
     { "Tab Name": { "Section Name": [ field1, field2, ... ] } }
     ```
   - Each field describes: key, label, type (select/number/checkbox/text), options, constraints
   - A generic renderer builds the DOM from this structure
   - Saving collects values from the rendered fields automatically

3. **Collapsible section headers**
   - Each section within a tab has a clickable header with a chevron (▶/▼)
   - Sections start expanded by default
   - Collapse state could be remembered (optional setting or local storage)
   - Keyboard accessible: Enter/Space toggles collapse on focused header

4. **Per-extension settings namespace**
   - Settings structure: `settings.extensions.{extension_name}.{key}`
   - Extension API additions:
     - `calendar.getExtensionSetting(key, defaultValue)` — reads from extension's namespace
     - `calendar.setExtensionSetting(key, value)` — writes to extension's namespace
   - Backward compatibility: migrate any existing extension settings into the namespace (search for extension settings currently stored in the flat settings object)

5. **Extension settings registration**
   - Extensions can optionally declare their settings during `activate()`:
     ```js
     calendar.registerSettings('my_ext', [
       { key: 'enabled', label: 'Enable feature', type: 'checkbox', default: true },
       { key: 'threshold', label: 'Threshold', type: 'number', default: 5, min: 1, max: 100 },
     ]);
     ```
   - These are rendered automatically in the Extensions tab, grouped by extension name
   - Extensions that don't register settings just show their name and "loaded" status (current behavior)

### Architecture Guidance

- The data-driven approach means adding a new setting becomes: add entry to INITIAL_DATA + add entry to the structure definition. No more manual DOM code per setting.
- The tab system should be usable by any modal (e.g., a future "import/export" dialog could have tabs for "import" and "export").
- Consider how the current tabs (General, Logging, Extensions) map to sections. "General" might split into multiple sections: "Time & Date", "Views", "Events", "Display", "Advanced".

### Starting Points

- The current settings dialog implementation (how tabs are built, how values are collected on save)
- How `openModal()` works (what options it accepts, how content is structured)
- The constants file where settings defaults live (`INITIAL_DATA.settings()`)

### New Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| (none new — settings dialog already has Ctrl+,) | | | |

### New Settings

| Key | Default | Type | Note |
|-----|---------|------|------|
| `user_extensions_dir` | `""` | text | Path for user extensions (used in feature 3 below) |

(Per-extension settings are dynamic — defined by each extension's `registerSettings` call.)

### Verification

- Open settings: tabs visible and stable (no jumping when switching)
- Each section has a collapsible header — click toggles it
- All existing settings still work (values persist across save/reopen)
- Extension with registered settings shows its controls in Extensions tab
- Extension without registered settings shows name + "loaded" (unchanged)

---

## 3. Extension Architecture + Rename

### Summary

Three changes: (A) rename "calendar groups" to "calendars" throughout the codebase, (B) add extension dependency support to the loader, and (C) split built-in extensions into core/base meta-groups.

### Why This Order

Renaming happens first because implementing "extension groups" while the code still calls calendar hierarchy "groups" would be maximally confusing. After the rename, "group" unambiguously means event-grouping.

### Sub-features

1. **Rename: "calendar groups" → "calendars"**
   - `group-ops.js` → `calendar-ops.js`
   - `addGroup()` → `addCalendar()`, `updateGroup()` → `updateCalendar()`, etc.
   - `group:created` → `calendar:created`, `group:updated` → `calendar:updated`, etc. (bus events)
   - `group_id` field on events → `calendar_id`
   - `getState('groups')` → `getState('calendars')`
   - `groups.json` data file → `calendars.json` (with migration: if old file exists, rename it)
   - `group-panel.js` → `calendar-panel.js`
   - `group-dialog.js` → `calendar-dialog.js`
   - Update all extensions that reference groups (context menu, event_ops, templates, etc.)
   - Update all design documents
   - **Important**: Keep `group_event_id` field name unchanged — this IS event grouping, which correctly uses "group"
   - Extension API: `addGroup → addCalendar`, `updateGroup → updateCalendar`, `deleteGroup → deleteCalendar`, `restoreGroup → restoreCalendar`
   - Add backward-compatible aliases during migration? Or clean break? (Decide during research — if no external user extensions exist yet, clean break is fine)

2. **Extension dependencies**
   - Extensions may optionally export: `export const dependencies = ['undo', 'context_menu'];`
   - The loader collects all dependency declarations and performs topological sort
   - Cycle detection with clear error message
   - Missing dependency: warn (toast + log), load extension anyway (soft failure)
   - `EXTENSION_LOAD_ORDER` remains as a fallback for extensions without dependency declarations
   - User extensions (from extensions.json) are loaded after all built-ins

3. **Core/Base meta-extension split**
   - Create `meta_core.js` — dependencies only, no code:
     ```js
     export const dependencies = [];  // loads first (has no deps)
     export function activate() {}    // no-op
     ```
     The "core" extensions load via `EXTENSION_LOAD_ORDER` priority, not meta-extension deps (they have no deps to declare — they ARE the base layer).
   - Create `meta_base.js` — dependencies on all non-core extensions:
     ```js
     export const dependencies = ['command_palette', 'search_panel', 'templates', ...];
     export function activate() {}
     ```
   - Core extensions (essential): undo, context_menu, event_navigation, navigation, quick_edit, event_ops, event_toggles, view_shortcuts, ui_shortcuts, drag
   - Base extensions (optional but shipped): command_palette, search_panel, search_panel_ui, templates, recurring_split, event_modifiers, location_link, reminders, refresh_watcher, trash (new)

4. **Trash as extension**
   - Move trash UI from the components directory into a new extension
   - The extension registers the trash dialog (using NavigableList from feature 1)
   - Also move the data operations (deleteEvent moves to trash, restoreEvent brings back) to the extension. Thus, it should be a core extensions.

5. **User extension path**
   - New setting: `user_extensions_dir` (string, defaults to `[data-dir-parent]/extensions`, which should translate to `~/.config/calendorio`)
   - When set, the loader also discovers `.js` files in that directory
   - Loaded after built-in extensions

### Architecture Guidance

- The rename is a big search-and-replace, but it's mechanical. Do it methodically: start with the data layer (storage, state), then bus events, then API surface, then UI components, then extensions.
- For dependencies: keep it simple. No version ranges, no optional deps, no conditional loading. Just "this must be loaded before me."
- The meta-extensions are a convenience for users who want to disable whole categories. A user could remove `meta_base.js` and only load specific extensions they want.

- split each of the steps to a different commit:
  - rename (with migration)
  - deps
  - meta-extensions
  - trash extension
  - user extension path
and name it `git commit -m "session 36: 1-2: %s"` (with that exact string as %s, no multi-line commit messages.)

### Starting Points

- The extension loader (how extensions are discovered, sorted, loaded)
- How bus events are emitted (search for `bus.emit('group:`)
- The state.js file (where `groups` is stored and accessed)
- The calendar API surface in core/extensions.js (all group-related methods)

### New Keyboard Actions

None new (trash already has its dialog shortcut via `ui.trash`).

### New Settings

| Key | Default | Type | Note |
|-----|---------|------|------|
| `user_extensions_dir` | `[data-dir-parent]/extensions` | text | Additional directory to load extensions from |

### Verification

- After rename: app boots, create event, assign to calendar, delete calendar (orphans events), undo
- After deps: extensions load in correct order (check logs), circular dep shows error
- After split: remove `meta_base.js` from extensions dir → only core features work
- Trash extension: open trash, navigate items with keyboard, restore, undo restore
- User extensions: create a test .js file in the configured dir → it loads and activates

---

## 4. Multi-Event Handling

### Summary

Implement keyboard-driven multi-selection, fix right-click behavior on multi-selected events, activate the dormant event grouping system, add "select all" from search, and build a mass-edit dialog for bulk operations.

### Sub-features

1. **Multi-selection keyboard navigation**
   - New actions:
     - `event.multi-select-next` (Alt+↓): move focus to next event, ADD it to multi-selection
     - `event.multi-select-prev` (Alt+↑): move focus to previous event, ADD it to multi-selection
     - `event.multi-select-toggle` (Alt+Space): toggle current event in/out of multi-selection without moving
   - These complement Ctrl+click (which already works for mouse users)
   - Visual: highlight color for multi-selected events (already exists via CSS `.multi-selected`)

2. **Fix right-click on multi-selection**
   - Currently: right-clicking a selected event "breaks" the multi-selection and shows single-event menu
   - Fix: if the right-clicked event is part of the multi-selection, show the multi-selection context menu instead
   - Multi-selection menu items: Group, Mass Edit, Delete All, Duplicate All

3. **Implement event grouping**
   - The `group_event_id` field already exists in the event schema but is unused
   - When grouping: generate a shared `group_event_id`, assign to all selected events
   - When dragging a grouped event: move all siblings by the same offset
   - When ungrouping: clear `group_event_id` on all events in the group
   - Visual: subtle visual indicator that events are grouped (e.g., a small chain/link icon, or a shared border highlight)
   - Keyboard: `Ctrl+G` to group selected, `Ctrl+Shift+G` to ungroup

4. **Select all from search results**
   - When search results are visible, `Ctrl+Enter` adds all result event IDs to multi-selection
   - Useful for "find all meetings, then mass-edit them" workflow
   - Also add to the search panel UI as a button: "Select All Results"

5. **Mass edit dialog**
   - Opened via right-click menu on multi-selection → "Mass Edit"
   - Also accessible via keyboard action (register it)
   - The dialog presents bulk operations (not a full event form):
     - **Shift time**: "Delay/advance all events by HH:MM" (positive = later, negative = earlier)
     - **Move to calendar**: dropdown of available calendars
     - **Toggle flags**: checkboxes for all-day, break, uncertain, background (each is a tri-state: set/unset/unchanged)
     - **Override color**: color picker (or "keep current")
     - **Delete all**: danger action with confirmation
   - All operations wrapped in a single undo group ("Mass edit N events")
   - Uses NavigableList if the operation list grows large enough

### Architecture Guidance

- Multi-selection state already exists (`multiSelectedIds` Set in selection.js). The keyboard actions just need to call `selectEvent(id, { addToMulti: true })` with the appropriate next/prev event.
- Event grouping: when dragging, the drag extension already handles multi-selected events. Make sure it also handles `group_event_id` siblings (find all events with same group_event_id, move them together).
- Mass edit: this is best as part of an existing extension (event_ops) rather than a new extension, since it's a natural extension of event operations.


- split each of the steps to a different commit:
  - multi-selection keyboard
- right-click behavior
- event grouping
- select all from search
- mass edit dialog
and name it `git commit -m "session 38: 1-4: %s"` (with that exact string as %s, no multi-line commit messages.)


### Starting Points

- The selection module (how `multiSelectedIds` is managed, how `selectEvent` works with `addToMulti`)
- The drag extension (how it handles movement — does it already support multi-selected movement?)
- The context menu extension (how items are added for different contexts)
- The event schema (where `group_event_id` lives, what operations already reference it)

### New Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `event.multi-select-next` | Add next event to selection | `Alt+ArrowDown` | Selection |
| `event.multi-select-prev` | Add previous event to selection | `Alt+ArrowUp` | Selection |
| `event.multi-select-toggle` | Toggle event in selection | `Alt+Space` | Selection |
| `event.select-all-results` | Select all search results | `Ctrl+Enter` | Search |
| `event.group` | Group selected events | `Ctrl+g` | Selection |
| `event.ungroup` | Ungroup selected events | `Ctrl+Shift+g` | Selection |
| `event.mass-edit` | Mass edit selected events | (none) | Selection |

### New Settings

| Key | Default | Type | Note |
|-----|---------|------|------|
| (none required — operations use existing settings for step sizes, etc.) | | | |

### Verification

- Alt+↓/↑: multi-selection grows as you navigate (visual highlight on each)
- Alt+Space: toggles current event in/out without moving
- Right-click on multi-selected event: shows "Group", "Mass Edit", "Delete All"
- Ctrl+G on 3 selected events: creates group. Drag one → all move together.
- Ctrl+Shift+G: ungroups. Drag one → only it moves.
- Search, Ctrl+Enter: all results become multi-selected
- Mass Edit → Shift +30min: all selected events move 30 minutes later. Ctrl+Z undoes all at once.
