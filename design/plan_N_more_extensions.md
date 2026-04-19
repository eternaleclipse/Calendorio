# Plan N — Extract Core Code into Extensions

## Motivation

The guidelines say: *"The core will be as slim as possible."* Currently, a lot of code in `actions/` follows the exact same `registerAction` pattern as extensions but lives in core. This plan extracts it.

## What Moves

### Tier 1 — Clean wins (544 lines, trivial API additions)

| Source file | New extension | Lines | Notes |
|---|---|---|---|
| `actions/quick-edit.js` | `quick_edit` | 164 | Zero DOM coupling. All API calls already available. |
| `actions/navigation.js` | `navigation` | 87 | Keyboard-to-state mapping. |
| `interaction/drag.js` | `drag` | 293 | Mouse interaction. Android can skip it. |

### Tier 2 — Requires API surface additions (~730 lines)

| Source file | New extension | Lines | Notes |
|---|---|---|---|
| `core/context-menu-handler.js` | `context_menu` | 203 | Right-click menu building. Hooks `contextmenu` on container. |
| Part of `actions/event-actions.js` | `view_shortcuts` | ~40 | d/w/m/3 + Ctrl+J/K scroll. |
| Part of `actions/event-actions.js` | `event_ops` | ~150 | Create/edit/delete/duplicate/copy-to-date. |
| Part of `actions/event-actions.js` | `event_navigation` | ~80 | Next/prev/next-in-day/prev-in-day/deselect/context-menu-key. |
| Part of `actions/event-actions.js` | `event_toggles` | ~60 | Toggle break/all-day + dialog keydown handler. |
| Part of `actions/ui-actions.js` | → `search_panel` | ~40 | Search scope toggles + chord move into existing extension. |
| `actions/ui-actions.js` | `ui_shortcuts` | ~100 | Sidebar, settings, shortcuts, trash, refresh. |

### RTL

| Source | New extension | Notes |
|---|---|---|
| `util/rtl.js` usage | `rtl` | Event block decorator + dialog hook for text direction. |

## What Stays in Core

- **state.js, storage.js, keyboard.js** — infrastructure
- **core/extensions.js** — extension loader
- **core/view-manager.js** — view lifecycle
- **core/selection.js** — selection state + visuals (too coupled to rendering)
- **core/view-callbacks.js** — fundamental click wiring
- **components/** — rendering components, UI primitives
- **util/** — shared libraries
- **app.js** — initialization orchestrator

## API Additions

All "expose existing function" — one line each in `createExtensionAPI()`:

| Method | Source module |
|---|---|
| `getSelectedEvent()` | `selection.js` |
| `getVisibleEventsSorted()` | `selection.js` |
| `selectNextEvent()` | `selection.js` |
| `selectPrevEvent()` | `selection.js` |
| `getMultiSelectedIds()` | `selection.js` |
| `setExclusiveKeyHandler(fn)` | `keyboard.js` |
| `showContextMenu(x, y, items, opts)` | `context-menu.js` |
| `closeContextMenu()` | `context-menu.js` |
| `isContextMenuOpen()` | `context-menu.js` |

## Result

| Metric | Before | After |
|---|---|---|
| Lines in actions/ | ~774 | 0 (directory removed) |
| Core context-menu-handler | 203 | 0 (deleted) |
| Core interaction/drag | 293 | 0 (deleted) |
| Extension count | 9 | ~20 |
