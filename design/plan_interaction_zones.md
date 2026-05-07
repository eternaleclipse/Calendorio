# Design: Interaction Zones

## Problem

The keyboard system maps combos directly to actions with no concept of *where* in the UI the interaction happens. This causes:

1. **Ctrl+C in sidebar fires "copy event details"** instead of copying text — because `event.copy` checks selection state, not focus context
2. **Shift+Arrow means different things** in different areas (move event vs reorder calendar vs move between storage tabs) — currently solved with capture-phase hacks and key interceptors
3. **No path to touch/gesture support** — swipe-left should close the sidebar OR navigate days, depending on where the gesture starts
4. **The storage area's key interceptor** (`pushKeyInterceptor` that overrides ArrowUp/Down when a storage event is selected) is a workaround for the missing zone concept

All of these are the same problem: **a gesture resolves to an action based on where in the UI it occurs.**

## Architecture

### Zone Registry

Zones are **hierarchical**, using path-like names. A parent zone matches all its children.

```
Zones:
  global                    → document            (undo, settings, palette)
  mainView                  → .day-view-wrapper   (event nav, view switching)
  mainView/eventBlock       → (future: per-block interaction)
  sidebar                   → #calendar-panel     (shared sidebar actions)
  sidebar/calendarList      → .calendar-list-wrapper  (calendar nav, reorder)
  sidebar/searchPanel       → .search-panel-wrapper   (search result nav)
  storageArea               → #right-panel        (shared storage actions)
  storageArea/events        → (storage event nav)
  storageArea/tabs          → (storage tab nav)
```

**Matching rule:** An action fires if its zone equals `activeZone` OR is a prefix of `activeZone` (separated by `/`). Plus `global` always matches.

Example: if `activeZone` is `sidebar/calendarList`:
- `global` → fires
- `sidebar` → fires (parent)
- `sidebar/calendarList` → fires (exact match)
- `sidebar/searchPanel` → does NOT fire (sibling)
- `mainView` → does NOT fire

Extensions register their own zones:
```js
calendar.registerZone('storageArea', () => document.getElementById('right-panel'));
calendar.registerZone('storageArea/events', () => document.querySelector('.storage-event-list'));
```

Core registers built-in zones at startup.

### Active Zone State

An explicit `activeZone` key in the reactive state store:

```js
set('activeZone', 'mainView');  // default at startup
```

**Who updates it:**
- `focusin` listener on each zone's DOM scope — when focus enters a zone, `activeZone` updates automatically
- Toggle-focus actions set it explicitly (`calendar.toggle-focus` → `'sidebar'`, `storage.toggle-focus` → `'storageArea'`)
- When focus returns to body (nothing focused), `activeZone` retains its last value
- Modal guard is separate — modals don't change `activeZone`, they suppress action dispatch entirely

**Relationship to `selectedEventId`:** These are orthogonal. Selection persists across zone changes. A user can select an event, toggle to the sidebar, check a calendar, toggle back — event still selected. The zone determines which *shortcuts* fire, not which *data* is selected.

### Actions Declare Zones

`registerAction` gains a `zone` parameter:

```js
registerAction('event.copy', {
  zone: 'mainView',
  defaults: ['Ctrl+c'],
  ...
});

registerAction('undo.undo', {
  zone: 'global',
  defaults: ['Ctrl+z'],
  ...
});

registerAction('calendar.move-up', {
  zone: 'sidebar/calendarList',
  defaults: ['Shift+ArrowUp'],
  ...
});
```

**Zone as a list** — for actions that work in multiple zones with the same handler:

```js
registerAction('event.move-later', {
  zone: ['mainView'],
  defaults: ['Shift+ArrowDown', 'Shift+j'],
  ...
});
```

All `zone`s are assigned as lists, with most listing a single zone.
If `['global']` is in the list, the list must be of length 1.

### Extension Zone Extension — `addActionZone`

Extensions must NOT declare zones they don't own. Core actions register with `zone: ['mainView']`.
Extensions that want those actions to also work in their zone use `addActionZone`:

```js
// storage_area_keys.js extends core actions into storageArea
calendar.addActionZone('event.move-later', 'storageArea');
calendar.addActionZone('event.edit', 'storageArea');
// ... etc
```

This preserves dependency direction: core never mentions storage, storage extends core.

### Dispatch Logic

In `keyboard.js handleKeyDown`:

```
1. Modal guard (existing) — if modal open, return
2. Context menu guard (existing) — if context menu open, return
3. Key interceptor stack (existing, for drag cancellation etc.)
4. Input guard — if in INPUT:
     bare keys → yield (type normally)
     modifier combos → continue (zone system will filter)
5. Resolve combo → action IDs
6. Read activeZone from state
7. Filter actions: keep those where zone includes activeZone OR zone is 'global'
8. If in INPUT, further filter: only keep actions with global zone
   (mainView/sidebar/storageArea actions don't fire in text inputs)
9. Fire surviving actions
```

Step 8 is the key insight: **zone replaces the `acvxzy` character list AND the `global` flag concept.** Actions in the `global` zone fire in text inputs. Actions in any other zone don't. No hardcoded character list, no per-action flag — just the zone.

### Conflict Detection

Currently: any combo with >1 action is a conflict.

With zones: a conflict is when two actions share the same combo AND have overlapping zones.

```js
// No conflict — different zones:
event.next         (ArrowDown, zone: mainView)
storage.next-event (ArrowDown, zone: storageArea/events)

// No conflict — different zones:
event.move-later   (Shift+ArrowDown, zone: [mainView, storageArea])
calendar.move-down (Shift+ArrowDown, zone: sidebar/calendarList)

// Conflict — overlapping zones:
event.next (ArrowDown, zone: mainView)
event.prev (ArrowDown, zone: mainView)  // user remapped this by mistake

// Conflict — parent covers child:
some.action (Ctrl+x, zone: sidebar)
other.action (Ctrl+x, zone: sidebar/calendarList)  // parent fires here too
```

The shortcuts dialog shows conflicts per-zone and makes zone membership visible.

### Mirrored Shortcuts

Some actions are conceptually paired — different handlers but should always share the same shortcut:

```
event.next         (zone: mainView)      → ArrowDown
storage.next-event (zone: storageArea)   → should mirror event.next's shortcuts
```

Implementation: `mirrorOf` property on actions:

```js
registerAction('storage.next-event', {
  zone: 'storageArea',
  mirrorOf: 'event.next',   // inherits shortcuts from event.next
  handler: () => { ... },   // different handler
});
```

When the user changes `event.next`'s shortcuts, `storage.next-event` updates automatically. The shortcuts dialog shows this relationship. Mirrored actions don't appear in the conflict check (they intentionally share combos).

This replaces the storage area's `storageKeyMap` entirely. Instead of a hardcoded map that duplicates shortcut assignments, each storage action mirrors its mainView counterpart.

### Default Zone for Existing Actions

To avoid a massive one-time migration, the default zone is `'global'` — matching current behavior where all actions fire everywhere (except the input guard). Actions are then progressively assigned to specific zones.

**Migration priority:**
1. Event clipboard (`event.copy`, `event.cut`, `event.paste`) → `mainView` — fixes the Ctrl+C bug immediately
2. Event navigation (`event.next`, `event.prev`) → `mainView` — fixes ArrowDown escaping sidebar
3. Quick edit actions → `['mainView', 'storageArea']` — shared behavior
4. Calendar panel actions → `sidebar` — already zone-specific
5. Storage actions → `storageArea` — already zone-specific
6. Everything else → review case by case

Note: this plan will be considered "done" only once the migration is finished, and no migration code is left.
This may require human intervention, and manual testing, and that's encouraged.
But this plan will complete only after the entire migration code, the entire "middle" step, is resolved, and no leftovers are left in the codebase.

### Retiring Workarounds

Once zones are in place, these can be removed:

1. **Storage area key interceptor** (`storage_area_keys.js:282-319`) — the `pushKeyInterceptor` + `storageKeyMap` that overrides shortcuts when a storage event is selected. Replaced by zone-scoped actions + `mirrorOf`.

2. **Calendar panel capture-phase Shift+Arrow handler** (`calendar-panel.js:75-92`) — the wrapper keydown listener that intercepts before NavigableList. Replaced by `calendar.move-up/down` with `zone: 'sidebar'`.

3. **The `acvxzy` character list** in keyboard.js — replaced by the zone system's natural behavior (non-global actions don't fire in text inputs).

4. **The `isStorageEvent` checks** scattered in event handlers — replaced by zone dispatch.

5. **Smart-move actions** (`storage.smart-move`, `storage.smart-move-to-day`) — runtime context detection replaced by zone-scoped `storage.move-to` (mainView) and `storage.move-from` (storageArea) sharing the same shortcut.

### Touch / Gesture (Future Extension)

The zone system naturally extends to touch. A gesture occurs on a DOM element → resolve which zone contains it → look up the gesture-action mapping for that zone.

```js
registerGesture('swipe-left', {
  zone: 'mainView',
  action: 'nav.next-day',
});

registerGesture('swipe-left', {
  zone: 'sidebar',
  action: 'ui.toggle-sidebar',
});

registerGesture('long-press-drag', {
  zone: 'sidebar .calendar-item',
  action: 'calendar.reorder-drag',
});
```

Zone resolution for touch uses the touch target element instead of `document.activeElement`. Same zone registry, same dispatch logic, different input source.

This is a separate body of work but the zone architecture supports it without changes.

## Open Questions

1. **How does the shortcuts dialog present zones?** Options: group by zone, show zone as a badge, filter by zone. The dialog already groups by category — zone could be a secondary grouping or a filter.
Answer: we'll deal with it later. Not in this session.
But we do need to add a UI for "select zone". It should be a sort-of-dropdown but one that allows multi-selection.

2. **How do extensions discover available zones?** The extension API should expose `getZones()` so extensions can target existing zones or register new ones.
Answer: yes. A `getZones` API is nice. It will return a map of zone-name : DOM-element

3. **Should zone-as-list use hierarchy or explicit lists?** `zone: ['mainView', 'storageArea']` is explicit. Alternatively, a shared parent zone could group them — but mainView and storageArea don't share a parent. Explicit lists are clearer.
Answer: explicit lists.

4. **What happens when `activeZone` is a parent (e.g., `sidebar`) and both child-zone actions exist?** If actions exist for `sidebar/calendarList` and `sidebar/searchPanel` with the same combo, neither fires when `activeZone` is just `sidebar` (they're more specific). Only `sidebar`-level actions fire. This feels correct — the parent zone is for shared sidebar behavior.
Answer: that probably shouldn't happen. Most actions should set `sidebar/calendarList` or `sidebar/searchPanel` the `activeZone`, thus the problem should rarely happen.
But, in the case that it does happen, and the `activeZone` is the parrent - than non of its children should be treated as the `activeZone`, and only actions corresponding to the parent should fire.

## Implementation Phases

We'll use a new session number for this implementation.

### Phase 1: Zone core + keyboard dispatch
- Zone registry (register/resolve)
- `activeZone` state + `focusin` auto-update
- `zone` parameter on `registerAction`
- Updated `handleKeyDown` dispatch with zone filtering
- Updated conflict detection
- `mirrorOf` support

### Phase 2: Action migration
- Assign zones to all 171 actions (most stay `global` initially)
- Priority: clipboard, navigation, quick-edit → specific zones
- Retire storage area key interceptor
- Retire calendar panel capture-phase Shift+Arrow handler
- Remove `acvxzy` list

### Phase 3: Shortcuts dialog
- Show zone membership
- Smart conflict detection (same-zone only)
- Show mirrored shortcuts
- Zone filter/grouping

### Outside this session: Touch gesture framework (separate project)
- Gesture recognizers (swipe, long-press, long-press-drag)
- `registerGesture` API
- Zone-scoped gesture dispatch
- Platform-specific settings

## Files to modify

| File | Change |
|---|---|
| `keyboard.js` | Zone-aware dispatch, remove `acvxzy`, conflict detection update |
| `state.js` | Add `activeZone` to data |
| `core/extensions.js` | Expose `registerZone`, `getZones`, `zone` param on `registerAction` |
| `consts.js` | Default `activeZone` in INITIAL_DATA |
| Every extension with `registerAction` | Add `zone` parameter |
| `storage_area_keys.js` | Replace interceptor with `mirrorOf` + zone-scoped actions |
| `calendar-panel.js` | Remove Shift+Arrow capture handler (becomes zone-scoped action) |
| `shortcuts-dialog.js` | Zone display, smart conflicts |
| `settings-registry.js` | No change (zones are not settings) |

## Verification

1. Ctrl+C in sidebar filter → copies text (not "copy event details")
2. Ctrl+Z in sidebar filter → fires app undo
3. Shift+ArrowUp in sidebar → moves calendar (not event)
4. Shift+ArrowDown in main view → moves event later
5. ArrowDown in sidebar/calendarList → navigates calendar list (not event.next)
6. ArrowDown in storageArea/events → navigates storage events
7. Same shortcut (ArrowDown) in different zones → no conflict warning
8. Changing event.next shortcut → storage.next-event updates automatically
9. All 171 actions accessible via command palette regardless of zone
10. Toggle-focus actions correctly switch activeZone
