# Planning: Gmail Integration

## What the Code Has (Good Foundations)

**1. `extra_data` pattern** — Events already carry an open map for extension data. Storage area uses `extra_data.storage`, event modifiers use `extra_data.event_modifiers`. A sync extension would naturally store `external_id`, `sync_state`, `etag` here. The pattern is proven.

**2. Calendar hierarchy** — `parent_id` exists on calendars. You could create `{ id: 'external-root', name: 'External', parent_id: null }` and nest Gmail calendars under it. The tree rendering already supports this.

**3. Event bus** — `event:created`, `event:willUpdate`, `event:updated`, `event:deleted`, `event:restored` all exist. A sync extension can listen and react. The `eventDialog:saving` hook can even intercept saves.

**4. Extension architecture** — Extensions activate, register actions, add dialog fields, hook into lifecycle. Sync would be an extension. The scaffolding is there.

**5. File watcher / reload** — The `refresh_watcher` extension detects external file changes and triggers `reloadAndRefresh()`. If sync writes to the JSON files, the UI already knows how to pick that up.

**6. iCal parser** — We already handle `DTSTART`/`DTEND` import and the `defined_by` mapping for iCal. Gmail's data model is essentially iCal. The translation logic exists in `calendorio/cli/consts.py` and the ical extension.

---

## What the Code Reveals as Hard Problems

### Problem 1: The Entire Persistence Layer is Synchronous

`addEvent`, `updateEvent`, `deleteEvent` — all synchronous. Write file, emit event, done. Every single mutation triggers `reloadAndRefresh()` which re-reads ALL files from disk.

Sync requires: async API calls, retry on failure, partial success, batching. If you import 200 Gmail events, the current pattern would trigger 200 file writes and 200 full reloads. There's no `addEvents(batch)` path.

### Problem 2: `updated_at` Conflates User Edits with Sync Writes

`updateEvent(id, changes)` always bumps `updated_at` to `nowISO()`. If sync pulls a remote change and calls `updateEvent`, it looks identical to a user edit. On next sync cycle, the event appears "locally modified" — triggering a push back to Gmail of the same data you just pulled. Infinite loop potential.

You need either:
- A `last_synced_at` separate from `updated_at`
- A way to distinguish "user mutation" from "sync mutation" (a `silent` flag, or a separate code path)

### Problem 3: No Concept of "Externally Owned" or "Read-Only"

Every event is fully editable. The dialog opens, you change anything, save. There's no guard. The `defined_by` radio buttons appear, `is_break` toggle is available, you can move it to storage.

For a Gmail event — what should be editable locally? Everything? Only local-only fields? Should editing title locally queue a push to Gmail? The code has zero infrastructure for answering "can this field be written back?"

### Problem 4: Trash Has No Concept of Remote Deletion

Current flow:
- `deleteEvent(id)` → splice from `events`, push to `deletedEvents`, write both files, emit `event:deleted`

What sync needs:
- **Local delete of synced event**: mark for remote deletion, but when? Immediately? On trash-empty? Currently trash has "restore" and "permanent delete" — neither calls any external API.
- **Remote deletion detected on sync**: the event simply won't be in the Gmail response. Your code would need to find the local copy, call `deleteEvent` so it goes to trash properly. But `deleteEvent` emits `event:deleted` which triggers undo capture — so the user could "undo" a deletion that happened on someone else's phone.

### Problem 5: Break Splitting Crosses Calendar Boundaries

In `day-column.js`, break splitting scans **all events on the day** where `is_break: true`, then splits **all duration-defined events** on that day. There's no `calendar_id` filter.

If a user has a local break event (lunch), it will split Gmail events. If someone marks a Gmail event as a break (via your local metadata), it splits local events. This is probably desired — but it means your local-only concept (`is_break`) has side effects on synced events, and synced events can affect local rendering.

### Problem 6: Storage Area is Purely a Local UI Concept

Storage marks events with `extra_data.storage = true` and hides them from the calendar view. The event keeps its original `start`/`end` dates.

For a Gmail event in storage:
- The Gmail copy still exists at its original time. Other attendees still see it.
- If you move it out of storage to a different day, you'd need to update Gmail. But `moveFromStorageToDay` just calls `updateEvent` — there's no "also notify remote" hook.
- If someone else changes the Gmail event while it's parked in your storage, the sync would need to update a "hidden" event. The current code doesn't distinguish "storage events that need sync" from "purely local storage events."

### Problem 7: No Lookup by External ID

Events are stored as a flat array. Finding an event is done by `events.find(e => e.id === id)` using the local UUID. There's no index, no map by external ID.

On every sync cycle, to match "Gmail event X" to "local event Y", you'd scan ALL events looking for `extra_data.external_id === gmailId`. With thousands of events, this matters.

### Problem 8: `extra_data` Merge Semantics

`updateEvent(id, changes)` does:
```javascript
Object.assign(existing, changes)
```

If you pass `{ extra_data: { sync_state: 'synced' } }`, it **replaces** the entire `extra_data` object — clobbering `storage`, `event_modifiers`, everything. You'd need deep merge of `extra_data`, or always read-modify-write the full object. The code currently doesn't enforce this.

### Problem 9: Per-Calendar Settings Don't Exist

Settings are global. There's no way to configure:
- Sync interval per calendar
- Credentials per external calendar
- "Sync direction" (pull-only, push-only, bidirectional)
- Which local features to sync back (color mapping, etc.)

The calendar object itself only has: `id`, `name`, `parent_id`, `path`, `default_color`, `default_font_color`, `default_duration_minutes`, `default_reminders`, `sort_order`, `visible`.

### Problem 10: Recurrence Models May Differ

Our recurrence stores:
```javascript
{ type, interval, days_of_week, end_type, end_count, end_date, exceptions, starting_index }
```

Gmail uses RFC 5545 RRULE strings. Our iCal extension already parses these, but the local model is a **transformed** representation. A round-trip (Gmail -> local -> Gmail) might not preserve the exact RRULE string. And Gmail has recurrence features we might not model (BYSETPOS, BYYEARDAY, etc.).

---

## The Architectural Gap Summary

| Aspect | Current State | What Sync Needs |
|--------|--------------|-----------------|
| Writes | Synchronous, one-at-a-time | Async, batched, retriable |
| Change tracking | Single `updated_at` | User-edit vs sync-write distinction |
| Event identity | Local UUID only | External ID mapping + index |
| Editability | Everything editable always | Field-level authority (local vs remote) |
| Deletion | Local trash only | Bidirectional delete propagation |
| Storage area | Local UI state | Awareness of sync implications |
| Settings | Global only | Per-calendar configuration |
| Data merge | Shallow `Object.assign` | Deep merge for `extra_data` |
| Reload | Full reload on every mutation | Incremental, debounced |

The **extension system** is the right place to build this, and `extra_data` is the right place to store sync metadata. But the **core persistence layer** (event-ops, the reload pattern, the merge semantics) would need changes that go deeper than what an extension can do alone.

---

## Implementation Ideas

How to leverage what's good and solve what's hard, while keeping the user experience coherent with the calendar they already know.

---

### Leveraging Foundation 1: `extra_data` as Sync Metadata Store

The pattern is already proven — use it as-is. Every synced event carries its sync identity:

```javascript
event.extra_data.sync = {
  provider: 'google',            // which provider owns this
  external_id: 'abc123google',   // Gmail's event ID
  calendar_id: 'primary',       // Gmail's calendar ID
  etag: '"3203000000000000"',   // Gmail's change token (for conflict detection)
  last_synced_at: '2026-05-10T12:00:00Z',
  sync_state: 'synced',         // 'synced' | 'pending_push' | 'pending_delete' | 'conflict'
  raw_rrule: 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',  // preserve original, lossless
}
```

This is clean: other extensions (`storage`, `event_modifiers`) don't collide because they use their own keys.

---

### Leveraging Foundation 2: Calendar Hierarchy for Gmail Accounts

Create a top-level "External" node, then nest provider accounts and their calendars:

```
External/
  Gmail (dor@gmail.com)/
    Primary
    Work
    Birthdays
  Outlook (dor@company.com)/
    Main
```

In code, the structure already supports this:

```javascript
// Created once on first account link
{ id: 'external-root', name: 'External', parent_id: null, sort_order: 1 }

// Created per Gmail account
{ id: 'gmail-dor', name: 'Gmail (dor@gmail.com)', parent_id: 'external-root', sort_order: 0 }

// Created per remote calendar
{ id: 'gmail-dor-primary', name: 'Primary', parent_id: 'gmail-dor',
  default_color: '#4285f4',  // mapped from Gmail's colorId
  ...
}
```

The sidebar tree rendering already handles nested calendars — no UI work needed for displaying this.

---

### Leveraging Foundation 3: Event Bus as Sync Trigger

The sync extension listens to lifecycle events and queues outbound mutations:

```javascript
// In sync extension's activate()
bus.on('event:updated', ({ eventId, event, changes }) => {
  if (!event.extra_data.sync) return;           // not a synced event, ignore
  if (changes._fromSync) return;                // we caused this update, ignore (see Problem 2)
  markPendingPush(eventId, changes);
});

bus.on('event:deleted', ({ eventId, event }) => {
  if (!event.extra_data.sync) return;
  markPendingDelete(eventId, event.extra_data.sync);
});

bus.on('event:created', ({ event }) => {
  // User created event on a Gmail calendar — needs to be pushed
  const cal = getCalendar(event.calendar_id);
  if (isExternalCalendar(cal)) {
    markPendingPush(event.id, event);
  }
});
```

---

### Leveraging Foundation 4: Extension as the Sync Container

Sync lives as `extensions/google_sync/` with its own:
- `main.js` — lifecycle, bus listeners, periodic poll trigger
- `api.js` — Google Calendar API calls (OAuth, fetch events, push changes)
- `merge.js` — conflict resolution logic
- `queue.js` — outbound mutation queue (pending pushes/deletes)
- `config.json` — declares dependencies on core and other extensions

The extension pattern gives us: clean activation, settings registration, keyboard actions (e.g., "Force sync now"), context menu items ("Push this event to Gmail"), and dialog field injection (showing sync status on event dialog).

---

### Leveraging Foundation 5: File Watcher for Background Sync Writes

If sync runs in a background process (or worker), it writes to `events.json` directly. The existing `refresh_watcher` detects the file change and shows "External changes detected — Refresh". This means the simplest MVP sync doesn't even need to integrate with the UI deeply:

```
Background sync process:
  1. Poll Gmail API
  2. Read events.json
  3. Merge changes
  4. Write events.json

Frontend:
  - Detects file change via watcher
  - Shows refresh banner (already exists)
  - User clicks Refresh (or auto-refresh setting)
```

This decouples sync timing from UI entirely. The sync process could even be a separate Node script or CLI command.

---

### Leveraging Foundation 6: iCal Parser for Field Mapping

Gmail's API returns events in a structure very close to iCal. The existing parser logic (`defined_by` mapping, timezone handling, recurrence parsing) can be reused:

```javascript
// Reuse existing logic from ical extension
import { icalEventToLocal } from '../ical/parser.js';

function gmailEventToLocal(gmailEvent) {
  // Gmail's format is close enough to map through the same converter
  return {
    title: gmailEvent.summary,
    start: gmailEvent.start.dateTime || gmailEvent.start.date,
    end: gmailEvent.end.dateTime || gmailEvent.end.date,
    defined_by: ['start', 'end'],  // Gmail events are always start+end
    all_day: !!gmailEvent.start.date,
    description: gmailEvent.description || '',
    location: gmailEvent.location || '',
    // ... map other shared fields
  };
}
```

---

### Solving Problem 1: Batch Operations for Sync

Add a `batchAddEvents` / `batchUpdateEvents` path that writes once and emits once:

```javascript
// New function in event-ops.js
export function batchAddEvents(eventsArray, { silent = false } = {}) {
  const events = state.get('events');
  const created = [];

  for (const overrides of eventsArray) {
    const event = createEvent(overrides);
    events.push(event);
    created.push(event);
  }

  saveEvents(events);  // Single file write

  if (!silent) {
    bus.emit('events:batchCreated', { events: created });
  }

  return created;
}

export function batchUpdateEvents(updates, { silent = false } = {}) {
  // updates = [{ id, changes }, { id, changes }, ...]
  const events = state.get('events');

  for (const { id, changes } of updates) {
    const idx = events.findIndex(e => e.id === id);
    if (idx === -1) continue;
    Object.assign(events[idx], changes, { updated_at: nowISO() });
  }

  saveEvents(events);  // Single file write

  if (!silent) {
    bus.emit('events:batchUpdated', { updates });
  }
}
```

The UI reloads once after the batch, not N times. The `silent` flag is for sync-initiated writes (see Problem 2).

---

### Solving Problem 2: Distinguishing User Edits from Sync Writes

Two-part solution:

**Part A**: A `_fromSync` marker on changes that the bus listeners can check:

```javascript
// Sync extension writing a pulled change
calendar.updateEvent(eventId, {
  title: remoteEvent.summary,
  start: remoteEvent.start,
  _fromSync: true,  // stripped before save, but visible to bus listeners
});
```

**Part B**: Separate `updated_at` (any change) from `user_updated_at` (user-initiated only):

```javascript
// In updateEvent:
export function updateEvent(id, changes) {
  const { _fromSync, ...cleanChanges } = changes;
  const now = nowISO();

  cleanChanges.updated_at = now;
  if (!_fromSync) {
    cleanChanges.user_updated_at = now;  // Only bumped on real user edits
  }

  // ... apply and save
}
```

Sync compares `user_updated_at > extra_data.sync.last_synced_at` to know if there's a local change to push. If not — the event was only touched by sync itself — no push needed.

---

### Solving Problem 3: Editable vs Synced Fields

Don't make events "read-only". Instead, make ALL fields editable locally, and let the sync extension decide what to push back. The user's experience stays the same — they can always change anything. The sync layer handles the consequences.

```javascript
// Fields that sync pushes back to Gmail when locally modified:
const SYNCABLE_FIELDS = ['title', 'start', 'end', 'description', 'location', 'all_day'];

// Fields that stay local-only (never pushed):
// color, font_color, is_break, defined_by, duration_minutes, extra_data.*

// In sync's push logic:
function buildGmailPatch(localEvent, changedFields) {
  const patch = {};
  for (const field of changedFields) {
    if (!SYNCABLE_FIELDS.includes(field)) continue;
    patch[gmailFieldName(field)] = localEvent[field];
  }
  return patch;  // Only pushes what Gmail understands
}
```

For the dialog — optionally show a subtle indicator on fields that will sync back:

```javascript
// In eventDialog:buildFields hook
if (event.extra_data.sync) {
  // Add a small sync icon next to title, start, end, description, location
  // Add a "local only" label next to is_break, defined_by, color overrides
}
```

This keeps everything editable (no degradation), but the user knows what their edit will affect.

---

### Solving Problem 4: Trash with Remote Awareness

Extend trash to understand "this deletion should propagate remotely":

```javascript
// When user deletes a synced event locally:
bus.on('event:deleted', ({ event }) => {
  if (event.extra_data.sync) {
    // Don't delete from Gmail immediately — add to pending delete queue
    syncQueue.add({
      action: 'delete',
      external_id: event.extra_data.sync.external_id,
      provider: event.extra_data.sync.provider,
      calendar_id: event.extra_data.sync.calendar_id,
    });
    // If user restores from trash before next sync, cancel the pending delete
  }
});

bus.on('event:restored', ({ event }) => {
  if (event.extra_data.sync) {
    syncQueue.cancel('delete', event.extra_data.sync.external_id);
  }
});
```

For remote deletions (event disappeared from Gmail):

```javascript
// During sync pull:
function handleRemoteDisappearance(localEvent) {
  // Move to trash with a marker explaining why
  localEvent.extra_data.sync.sync_state = 'deleted_remotely';
  calendar.deleteEvent(localEvent.id);
  // User sees it in trash with "(deleted from Gmail)" suffix
  // Restore = fork it into a local-only event (strip sync metadata)
}
```

Restoring a remotely-deleted event strips the sync link — it becomes local-only. This is intuitive: "Gmail removed it, but I want to keep it for myself."

---

### Solving Problem 5: Breaks Crossing Calendar Boundaries

This is actually fine as-is. The user's mental model is: "breaks are MY schedule structure, they apply to MY day." A lunch break splitting a Gmail meeting is exactly what you'd want — it shows you that the meeting conflicts with your break.

The only decision: should `is_break` be pushable to Gmail? No — it's a local rendering concept. Gmail has no equivalent. So:

```javascript
// is_break is never in SYNCABLE_FIELDS
// Break events on external calendars are local-only metadata
// They affect rendering of ALL events on the day (as today)
// This is correct behavior — no change needed
```

If the user creates a break event and assigns it to a Gmail calendar — that's fine. It lives locally, renders as a break, never touches Gmail. The `calendar_id` assignment is for color inheritance and organization, not for sync routing.

---

### Solving Problem 6: Storage Area for Synced Events

Two options. Let the user choose (setting):

**Option A: "Pause sync while in storage"** (simplest)

```javascript
// In sync's push logic:
function shouldPushEvent(event) {
  if (event.extra_data.storage) return false;  // Parked — don't push changes
  return true;
}

// In sync's pull logic:
function shouldPullUpdate(localEvent, remoteEvent) {
  if (localEvent.extra_data.storage) {
    // Event is parked. Still pull updates but mark as needing attention.
    localEvent.extra_data.sync.has_remote_changes = true;
    return 'update_silently';  // Update data but don't move it out of storage
  }
}
```

The user parks a Gmail event in storage. Gmail still has it at the original time. If someone else modifies it in Gmail, we note it silently. When the user moves it back out of storage, we push the new time to Gmail.

**Option B: "Detach on storage" (fork)**

```javascript
// Moving a synced event to storage severs the link:
function moveToStorage(eventId, tabId) {
  const event = getEvent(eventId);
  if (event.extra_data.sync) {
    // Ask user: "Detach from Gmail? The Gmail event will remain at its current time."
    // If yes: delete event.extra_data.sync (now local-only)
    // If no: use Option A behavior (pause)
  }
  // ... proceed with normal storage move
}
```

Recommendation: Option A as default, Option B available via context menu ("Detach from Gmail").

---

### Solving Problem 7: External ID Index

Build an in-memory index that's rebuilt on load:

```javascript
// In sync extension's activate():
let externalIdIndex = new Map();  // external_id -> local event id

function rebuildIndex(events) {
  externalIdIndex.clear();
  for (const event of events) {
    const syncMeta = event.extra_data.sync;
    if (syncMeta?.external_id) {
      externalIdIndex.set(syncMeta.external_id, event.id);
    }
  }
}

// Rebuild on data reload
bus.on('data:reloaded', () => {
  rebuildIndex(state.get('events'));
});

// O(1) lookup during sync:
function findLocalByExternalId(externalId) {
  const localId = externalIdIndex.get(externalId);
  if (!localId) return null;
  return state.get('events').find(e => e.id === localId);
}
```

This is extension-managed — no core change needed. The index lives in memory, rebuilt from data on each load. Fast and doesn't pollute the data model.

---

### Solving Problem 8: Deep Merge for `extra_data`

Fix in core. Change `updateEvent` to deep-merge `extra_data`:

```javascript
// In event-ops.js updateEvent:
export function updateEvent(id, changes) {
  const events = state.get('events');
  const idx = events.findIndex(e => e.id === id);
  if (idx === -1) return null;

  const existing = events[idx];
  const { extra_data: newExtra, _fromSync, ...rest } = changes;

  // Deep merge extra_data instead of clobbering
  if (newExtra) {
    existing.extra_data = { ...existing.extra_data };
    for (const [key, value] of Object.entries(newExtra)) {
      if (value === undefined) {
        delete existing.extra_data[key];  // explicit removal
      } else {
        existing.extra_data[key] = value; // per-extension-key merge (one level deep)
      }
    }
  }

  Object.assign(existing, rest);
  existing.updated_at = nowISO();
  if (!_fromSync) existing.user_updated_at = nowISO();

  saveEvents(events);
  bus.emit('event:updated', { eventId: id, event: existing, changes });
  return existing;
}
```

Now `updateEvent(id, { extra_data: { sync: { state: 'synced' } } })` only touches the `sync` key, leaving `storage`, `event_modifiers`, etc. intact. This is a safe core change — existing code already passes full `extra_data` objects per-key.

---

### Solving Problem 9: Per-Calendar Settings via Calendar Object Extension

Don't expand the settings registry. Instead, put sync config ON the calendar object itself (in `extra_data` — same pattern as events):

```javascript
// A Gmail calendar object:
{
  id: 'gmail-dor-primary',
  name: 'Primary',
  parent_id: 'gmail-dor',
  default_color: '#4285f4',
  visible: true,
  extra_data: {
    sync: {
      provider: 'google',
      account_id: 'dor@gmail.com',
      remote_calendar_id: 'primary',
      direction: 'bidirectional',   // 'pull_only' | 'push_only' | 'bidirectional'
      poll_interval_minutes: 5,
      last_full_sync: '2026-05-10T12:00:00Z',
      sync_token: 'CPDAlvb...',     // Google's incremental sync token
    }
  }
}
```

Credentials stored separately (not in calendars.json — that's plain JSON on disk):

```javascript
// Separate secure-ish file: sync_credentials.json (or OS keychain via Electron)
{
  "dor@gmail.com": {
    provider: "google",
    access_token: "ya29.xxx",
    refresh_token: "1//xxx",
    expires_at: "2026-05-10T13:00:00Z",
  }
}
```

This avoids any core settings changes. The sync extension owns its own config surface through calendar `extra_data` and its own data files.

---

### Solving Problem 10: Preserving Raw Recurrence Rules

Store the original RRULE alongside the parsed local representation:

```javascript
event.recurrence = {
  type: 'weekly',
  interval: 1,
  days_of_week: [0, 2, 4],
  end_type: 'never',
  exceptions: [],
}

event.extra_data.sync = {
  // ...
  raw_rrule: 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',  // original, untouched
}
```

On push back to Gmail, use `raw_rrule` if the user hasn't modified recurrence locally. If they have — regenerate from the local model (accepting potential lossy conversion):

```javascript
function getRecurrenceForPush(event) {
  const syncMeta = event.extra_data.sync;

  if (!recurrenceWasModifiedLocally(event)) {
    // User didn't touch recurrence — send back the original RRULE
    return syncMeta.raw_rrule;
  }

  // User modified it — convert our model back to RRULE (best-effort)
  return localRecurrenceToRRule(event.recurrence);
}

function recurrenceWasModifiedLocally(event) {
  // Compare event.user_updated_at on recurrence-relevant fields
  // vs sync.last_synced_at
  // Or: track specifically which fields changed (more complex)
  return event._recurrenceModified;  // set by dialog on recurrence field change
}
```

For Gmail recurrence features we don't model (BYSETPOS, etc.) — import them as `defined_by: ['start', 'end']` with no local recurrence object, and expand instances from Gmail's side on each sync. The event shows up correctly in the calendar but can't be edited as a recurring event locally. This is honest — we show what we can, and don't pretend to understand rules we can't represent.

---

### The Sync Cycle (Putting It All Together)

```javascript
async function syncCycle(calendarId) {
  const cal = getCalendar(calendarId);
  const syncConfig = cal.extra_data.sync;

  // 1. PULL: Get remote changes since last sync
  const remoteChanges = await fetchChanges(syncConfig);

  // 2. MERGE: For each remote change, find local event and reconcile
  const localUpdates = [];
  const localCreates = [];

  for (const remote of remoteChanges.updated) {
    const localId = externalIdIndex.get(remote.id);
    if (localId) {
      const local = getEvent(localId);
      const merged = mergeRemoteIntoLocal(local, remote);
      localUpdates.push({ id: localId, changes: { ...merged, _fromSync: true } });
    } else {
      localCreates.push(gmailEventToLocal(remote, calendarId));
    }
  }

  for (const remote of remoteChanges.deleted) {
    const localId = externalIdIndex.get(remote.id);
    if (localId) handleRemoteDisappearance(getEvent(localId));
  }

  // 3. WRITE locally (batch)
  if (localCreates.length) batchAddEvents(localCreates, { silent: true });
  if (localUpdates.length) batchUpdateEvents(localUpdates, { silent: true });

  // 4. PUSH: Send queued local changes to Gmail
  const pending = syncQueue.getPending(syncConfig.provider, syncConfig.remote_calendar_id);
  for (const mutation of pending) {
    await pushToGmail(mutation, syncConfig);
    syncQueue.markDone(mutation.id);
  }

  // 5. Update sync token for next incremental pull
  updateCalendar(calendarId, {
    extra_data: { sync: { ...syncConfig, sync_token: remoteChanges.nextSyncToken } }
  });

  // 6. Single reload
  reloadAndRefresh();
}
```

---

### UX Considerations

**What the user sees:**

- Gmail calendars appear in sidebar under "External" — toggle visibility like any calendar
- Gmail events render identically to local events (same colors, same interactions)
- A tiny sync icon (or subtle badge) on synced events — visible but not noisy
- All features work: break splitting, storage parking, color overrides, uncertain flag, etc.
- Editing title/time on a Gmail event = it syncs back. Editing color/flags = stays local.
- Deleting a Gmail event = goes to trash + queued for remote delete on next sync
- If conflict: toast notification "Event X was modified in Gmail — tap to review"

**What the user DOESN'T see:**

- Sync tokens, etags, internal state
- The distinction between "sync pull" and "sync push" — it's just "sync"
- Any degradation of features on external events

**Keyboard action:**

- `sync.now` — Force sync all external calendars immediately
- `sync.status` — Show sync status panel (last sync times, pending changes, errors)
