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
Zones (currently registered):
  global                    → document            (undo, settings, palette)
  mainView                  → .day-view-wrapper   (event nav, view switching)
  sidebar                   → #calendar-panel     (shared sidebar actions)
  sidebar/calendarList      → .calendar-list-wrapper  (calendar nav, reorder)
  sidebar/searchPanel       → .search-panel-wrapper   (search result nav)
  storageArea               → #right-panel        (storage panel actions)
```

**Matching rule:** An action fires if its zone equals `activeZone` OR is a prefix of `activeZone` (separated by `/`). Plus `global` always matches.

Example: if `activeZone` is `sidebar/calendarList`:
- `global` → fires
- `sidebar` → fires (parent)
- `sidebar/calendarList` → fires (exact match)
- `sidebar/searchPanel` → does NOT fire (sibling)
- `mainView` → does NOT fire

Core registers built-in zones in `app.js initKeyboard()`. Extensions register their own:
```js
calendar.registerZone('storageArea', () => document.getElementById('right-panel'));
```

### Active Zone State

An explicit `activeZone` key in the reactive state store (`state.js`), defaulting to `'mainView'`.

**Updated by:**
- `focusin` listener on each zone's DOM scope — when focus enters a zone, `activeZone` updates automatically (most-specific/deepest matching zone wins)
- Toggle-focus actions set it explicitly (`calendar.toggle-focus` → `'sidebar/calendarList'`, `storage.toggle-focus` → `'storageArea'`)
- `selectedEventId` subscriber in storage extension — selecting a storage event sets `'storageArea'`
- When nothing is focused, `activeZone` retains its last value
- Modal guard is separate — modals suppress action dispatch entirely without changing `activeZone`

**Relationship to `selectedEventId`:** Orthogonal. Selection persists across zone changes.

### Actions Declare Zones

`registerAction` accepts a `zone` parameter (always an array, default `['global']`):

```js
registerAction('event.copy', { zone: ['mainView'], defaults: ['Ctrl+c'], ... });
registerAction('undo.undo', { zone: ['global'], defaults: ['Ctrl+z'], ... });
registerAction('calendar.move-up', { zone: ['sidebar/calendarList'], defaults: ['Shift+ArrowUp', 'Shift+k'], ... });
```

### Extension Zone Extension — `addActionZone`

Extensions must NOT declare zones they don't own. Core actions register with their own zone (typically `['mainView']`). Extensions that want those actions to also fire in their zone use `addActionZone`:

```js
// storage_area_keys.js extends core actions into storageArea
calendar.addActionZone('event.edit', 'storageArea');
calendar.addActionZone('event.copy', 'storageArea');
calendar.addActionZone('event.move-later', 'storageArea');
```

This preserves dependency direction: core never mentions storage, storage extends core.

**Exception:** `event.move-next-day` and `event.move-prev-day` are intentionally NOT extended to storageArea because Shift+Arrow Left/Right is used for tab navigation in that zone.

### Mirrored Shortcuts — `mirrorOf`

An action can inherit another's shortcuts. When the source's shortcuts change, the mirror updates automatically:

```js
registerAction('storage.next-event', {
  zone: ['storageArea'],
  mirrorOf: 'event.next',   // inherits ArrowDown, j from event.next
  defaults: [],              // own defaults empty — inherited from source
  handler: () => { ... },
});
```

Mirrored actions are excluded from collision detection. The shortcuts dialog shows them as read-only with dashed borders and a "mirrors X" label.

### Dispatch Logic

In `keyboard.js handleKeyDown`:

```
1. Capture mode guard — if capturing shortcut for dialog, consume
2. Modal guard — if modal open, return
3. Context menu guard — if context menu open, return
4. Key interceptor stack (LIFO, for drag cancellation etc.)
5. Input guard — if in INPUT/TEXTAREA/SELECT:
     Escape → blur
     bare keys → yield (type normally)
     modifier combos → continue (zone system filters below)
6. Resolve combo → action IDs via comboToActions lookup
7. Read activeZone from state
8. Filter: keep actions where zone matches activeZone (or zone is 'global')
9. If in text input: further filter to global-zone actions only
10. Fire surviving actions
```

Step 9 replaces the old `acvxzy` character list. No hardcoded keys — the zone IS the decision.

### Conflict Detection

A conflict is when two actions share a combo AND have overlapping zones. Mirror pairs are excluded.

```
No conflict (different zones):  ArrowDown → event.next (mainView) + storage.next-event (storageArea, mirrorOf)
No conflict (different zones):  Shift+↓ → event.move-later (mainView) + calendar.move-down (sidebar/calendarList)
Conflict (same zone):           ArrowDown → event.next (mainView) + event.prev (mainView)
Conflict (parent covers child): Ctrl+x → sidebar action + sidebar/calendarList action
```

### Retired Workarounds

1. **Storage area key interceptor** — replaced by zone-scoped actions + `mirrorOf`
2. **Calendar panel capture-phase Shift+Arrow handler** — replaced by `calendar.move-up/down` with `zone: ['sidebar/calendarList']` and proper defaults
3. **`acvxzy` character list** — replaced by zone dispatch (non-global → no fire in inputs)
4. **Smart-move actions** (`storage.smart-move`, `storage.smart-move-to-day`) — replaced by `storage.move-to` (mainView) and `storage.move-from` (storageArea) sharing `Ctrl+Shift+s`

## Extension API

```js
calendar.registerAction(id, { name, category, zone, defaults, mirrorOf, handler });
calendar.registerZone(name, getElement);
calendar.getZones();              // Map<name, HTMLElement>
calendar.setActiveZone(zone);
calendar.addActionZone(actionId, zone);
```

## Shortcuts Dialog

- Zone badges shown on each action row (small tags)
- Mirrored actions show "mirrors X" label + dashed-border read-only badges (no add/remove)
- Search filter matches zone names
- Collision detection is zone-aware

## Touch / Gesture (Future)

The zone system extends to touch: gesture on DOM element → resolve zone → dispatch. Same registry, different input source. Separate project.

## Known Limitations

1. **No validation on `setActiveZone`** — setting a non-existent zone name silently works. Should validate against the zone registry.
2. **`addActionZone` list is brittle** — hardcoded action IDs in `storage_area_keys.js`. Consider category-based bulk extension (e.g., `addActionZone({ category: 'Quick Edit' }, 'storageArea')`).
3. **`focusin` auto-detection** depends on zone DOM scopes being registered before focus events occur. Extensions that register zones late may miss early focus events.

## Unit Tests

`test/unit/keyboard.test.js` covers:
- `zoneMatches` — global, exact, parent/child, sibling, unrelated, multi-zone, partial name
- `zonesOverlap` — global, same, parent/child, sibling, unrelated, multi-zone
- `registerZone` / `getZones` — registration, null element filtering
- `mirrorOf` — shortcut inheritance, no collision with source
- `addActionZone` — zone extension, dedup, unknown action
- `getCollisions` (zone-aware) — same zone, different zones, parent/child, case normalization, mirror exclusion
