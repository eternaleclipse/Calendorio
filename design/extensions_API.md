# Calendorio Extension API

Extensions are how most non-trivial features are shipped. They are ES modules that export a single `activate(calendar)` function. The `calendar` argument is the full API surface — a stable object the core provides to every extension.

---

## The Contract: `activate(calendar)`

```js
// my-extension.js
export function activate(calendar) {
  // everything you do goes here
}
```

Extensions are loaded once at startup. There is no hot-reload. The `calendar` API object is the only thing you need — no direct imports from core modules are required (or recommended).

---

## What You Can Do

### 1. React to events — the Bus

The heart of the extension system is an event bus. The core emits events when things happen; extensions listen.

```js
const off = calendar.on('event:created', ({ event }) => { ... });
off();  // unsubscribe

calendar.off('event:created', myHandler);  // alternative: pass the handler directly
calendar.emit('myExt:something', { data });
```

**Data events** (fired by storage operations):

| Event | Payload | When |
|---|---|---|
| `event:created` | `{ event }` | After a new event is saved |
| `event:willUpdate` | `{ id, before }` | Before an event is written (useful for capturing old state) |
| `event:updated` | `{ event, before }` | After an event is saved |
| `event:willDelete` | `{ event }` | Before an event is deleted |
| `event:deleted` | `{ eventId, event }` | After an event is moved to trash |
| `event:restored` | `{ event }` | After an event is restored from trash |
| `group:created` | `{ group }` | After a new calendar group is saved |
| `group:willUpdate` | `{ id, before }` | Before a group is written |
| `group:updated` | `{ group, before }` | After a group is saved |
| `group:willDelete` | `{ group }` | Before a group is deleted |
| `group:deleted` | `{ groupId, group }` | After a group is deleted |
| `group:restored` | `{ group }` | After a group is restored |

**UI events**:

| Event | Payload | When |
|---|---|---|
| `popup:created` | `{ element, title }` | After any modal/popup is created |
| `popup:closed` | `{ element, title }` | After any modal/popup is closed |
| `contextMenu:opening` | `{ context, items, ...contextData }` | Right before a context menu is shown — mutate `items` |
| `eventDialog:opened` | `{ event, modal, formData, isNew }` | After the event edit dialog is built, before snapshot |
| `eventDialog:saving` | `{ event, changes, modal, formData, isNew }` | When Save is clicked, after core fields collected |
| `eventDialog:hamburger` | `{ event, items, closeDialog }` | When the event dialog hamburger menu opens |

**App lifecycle**:

| Event | Payload | When |
|---|---|---|
| `data:reload` | — | Request a data reload from disk |
| `data:reloaded` | — | Fired after reload completes |
| `navigate` | `{ date }` | Navigate the view to a date |

**Undo group signaling** (handled by the `undo` extension, but emittable by any):

| Event | Payload |
|---|---|
| `undoGroup:begin` | `{ description }` |
| `undoGroup:end` | `{}` |

Extensions can also emit their own events on the shared bus. Use a namespaced prefix (`myExt:eventName`) to avoid collisions.

---

### 2. Read and watch app state

```js
const events = calendar.getState('events');
const settings = calendar.getState('settings');
const view = calendar.getState('currentView');
const date = calendar.getState('currentDate');

// React when state changes
calendar.subscribe('events', (newEvents) => { ... });
calendar.subscribe('currentView', (view) => { ... });
```

**Useful state keys**: `events`, `groups`, `settings`, `currentDate`, `currentView`, `selectedEventId`, `ndayCount`.

Settings consumed by the core and built-in extensions include: `week_start_day`, `date_format_order`, `date_format_sep`, `undo_age_prompt_minutes`, `undo_persist`.

---

### 3. Register keyboard actions

Every user-facing operation is a registered action with a name, category, default shortcuts, and a handler. The command palette lists them all.

```js
calendar.registerAction('myExt.doThing', {
  name: 'Do Thing',              // shown in command palette and shortcuts dialog
  category: 'My Extension',     // grouping in palette/settings
  description: 'What it does',  // optional, shown as tooltip
  defaults: ['Ctrl+Shift+T'],   // default keyboard shortcuts (users can remap)
  handler: () => { ... },
});
```

You can also read all registered actions (e.g. to build a custom launcher):

```js
const byCategory = calendar.getActions(); // Map<category, actions[]>
```

---

### 4. Add context menu items

The context menu is the right-click menu. Extensions add items dynamically via the `contextMenu:opening` bus event, which fires right before a menu is shown. Mutate the `items` array to add entries.

```js
calendar.on('contextMenu:opening', ({ context, event, day, weekStart, recurrenceDate, recurrenceIndex, items }) => {
  if (context === 'event') {
    items.push({ label: 'My Item', action: () => { ... } });
    items.push('separator');
  }
  if (context === 'day') { ... }
  if (context === 'week') { ... }
  if (context === 'slot') { ... }  // empty time slot
});
```

For recurring events, `recurrenceDate` and `recurrenceIndex` are provided alongside `event`.

---

### 5. Mutate calendar data

All data operations go through the API — not direct file access.

```js
// Events
await calendar.addEvent({ title: 'New event', start: '...', ... });
await calendar.updateEvent(id, { title: 'Updated' });
await calendar.deleteEvent(id);   // moves to trash
await calendar.restoreEvent(id);  // restores from trash

// Groups (calendars)
await calendar.addGroup({ name: 'My Calendar', ... });
await calendar.updateGroup(id, { color: '#ff0000' });
await calendar.deleteGroup(id);

// Force the UI to reload from disk
await calendar.reloadData();
```

These operations fire all the corresponding bus events (`event:created`, `event:updated`, etc.), so the undo extension — and any other listener — picks them up automatically.

**Selection and dialogs:**

```js
calendar.selectEvent(id);                                  // select an event
calendar.selectEvent(id, { recurrenceDate: '2026-04-18' }); // select a specific occurrence
calendar.showEventDialog(event, overrides, onSave);        // open the event edit dialog
```

These are first-class API methods — extensions should use them rather than importing from core modules directly.

---

### 6. Wrap operations in an undo group

Multi-step operations (e.g. copying a whole day) should be undoable as a single step:

```js
calendar.beginUndoGroup('Copy day to tomorrow');
try {
  await calendar.addEvent(...);
  await calendar.addEvent(...);
  // ... more mutations
} finally {
  calendar.endUndoGroup();
}
```

This is handled by the `undo` extension. If the undo extension is not loaded, these calls are harmless (the bus events are emitted but nobody listens).

---

### 7. Store extension data in files

Extensions get access to the same data directory the app uses, with path isolation:

```js
const data = calendar.readDataFile('my-extension/config.json');  // returns parsed JSON or null
await calendar.writeDataFile('my-extension/config.json', { key: 'value' });
```

Paths are relative to the app's data folder. Use a subdirectory named after your extension.

---

### 8. Watch for external file changes

The core starts file watching automatically. Extensions register callbacks to react when external changes are detected (e.g. Syncthing updating files):

```js
const handler = () => console.log('files changed externally');
calendar.onExternalChange(handler);

// cleanup if needed
calendar.removeExternalChangeListener(handler);
```

---

### 9. Know what platform you're on

```js
const platform = calendar.getPlatform(); // 'linux' | 'android' | 'unknown'
```

Useful for platform-specific UI or notification behavior.

---

### 10. Add UI to the app shell

**Toast notifications** — ephemeral messages in the corner:
```js
calendar.showToast('Something happened!', { type: 'success', duration: 3000 });
// type: 'info' | 'success' | 'warning' | 'error'
```

**Header bar buttons** — inject buttons into the top bar:
```js
const btn = document.createElement('button');
btn.textContent = 'My Button';
btn.addEventListener('click', () => { ... });
calendar.addHeaderWidget({ element: btn });
```

**Sidebar panels** — inject a panel into the left sidebar, above the group list:
```js
const wrapper = document.createElement('div');
// ... build your panel DOM ...
calendar.registerSidebarPanel(wrapper);
```

**Event block decorators** — called after every event block is rendered, for visual customization:
```js
calendar.addEventBlockDecorator((element, event, { color }) => {
  const mods = event.extra_data?.my_ext ?? {};
  if (mods.urgent) element.classList.add('my-ext-urgent');
});
```

---

### 11. Extend the event dialog

Two bus events let extensions inject fields into the event edit dialog:

- **`eventDialog:opened`** — dialog is built and visible. Inject DOM elements and initialize your fields in `formData`.
- **`eventDialog:saving`** — user clicked Save. Write your values from `formData` into `changes`.

```js
calendar.on('eventDialog:opened', ({ event, modal, formData, isNew }) => {
  formData.my_field = event?.my_field ?? '';

  const input = document.createElement('input');
  input.value = formData.my_field;
  input.addEventListener('input', () => { formData.my_field = input.value; });

  const descGroup = modal.querySelector('#evt-desc')?.closest('.form-group');
  descGroup?.insertAdjacentElement('afterend', input);
});

calendar.on('eventDialog:saving', ({ changes, formData }) => {
  changes.my_field = formData.my_field || null;
});
```

The `changes` object is what gets written to the event. Whatever you put in it will be saved.

---

### 12. Register a custom view

```js
calendar.registerView('my-view', (container, callbacks) => {
  // build and mount your view into container
  // callbacks: { onEventClick, onSlotClick, ... }
  return {
    render: () => { ... },    // called to refresh the view
    destroy: () => { ... },   // called when switching away
  };
});
```

The built-in views (day, nday, week, month) are registered the same way.

---

## Extension Loading

Extensions are ES modules. The app loads them during startup, in dependency order. Each gets its own fresh copy of the API object (calling `createExtensionAPI()` internally). A single extension's `activate()` error is caught and reported as a toast, without stopping other extensions from loading.

There are no required exports beyond `activate`. Extensions declare their dependencies in a manifest; the loader resolves the order.

---

## The `extra_data` Convention

Extensions that add persistent data to events should store it under `event.extra_data.<ext_name>`. Use the `updateEventExtData` helper for safe merging:

```js
// Storing — safe merge, won't clobber other extensions' data
await calendar.updateEventExtData(id, 'my_ext', { urgent: true });

// Reading
const mods = event.extra_data?.my_ext ?? {};
```

This avoids top-level field collisions between extensions and handles the `null`/`undefined` spreading edge cases automatically.

---

## Shipped Extensions (with What They Demonstrate)

| Extension | What it shows |
|---|---|
| **undo** | Listening to all data events; `restoreEvent`; undo grouping; header widgets; state subscription; `beginUndoGroup`/`endUndoGroup` |
| **command_palette** | Registering actions; reading all actions (`getActions`); emitting navigation events |
| **refresh_watcher** | External change callbacks; `reloadData`; injecting DOM outside the sidebar |
| **event_modifiers** | Event block decorators; `extra_data` pattern; injecting SVG into `<body>` |
| **reminders** | Event dialog hooks (`eventDialog:opened` / `eventDialog:saving`); periodic scheduler; platform notifications |
| **templates** | Context menu (`contextMenu:opening`); `showEventDialog`; file storage (`readDataFile`/`writeDataFile`); undo groups; reading state |
| **location_link** | Minimal dialog extension — two fields added via `eventDialog:opened`/`saving` |
| **recurring_split** | Context menu with recurrence-specific payload (`recurrenceDate`, `recurrenceIndex`); undo groups |
| **search_panel** | `registerSidebarPanel`; `selectEvent`; `showEventDialog`; state subscription (`events`); emitting custom events |

---

## Design Philosophy

- **The core is slim.** The core app renders events, manages state, and provides the API surface. Most user-visible features are extensions.
- **Extensions are isolated.** They communicate through the bus and the API, not by importing each other or touching core internals.
- **The bus is the contract.** The events listed in this document are stable. The core emits them; extensions listen. If an extension needs something the core doesn't emit yet, the right answer is to add a new bus event — not to reach into core modules.
- **Everything is opt-in.** Extensions that aren't loaded don't affect anything. Undo grouping works only if the undo extension is loaded. Context menu items only appear if an extension adds them.
- **Extensions can extend extensions.** The `templates` extension listens to `eventDialog:hamburger`, which the `undo` extension doesn't know about — they're decoupled. Any extension can define and emit its own events for other extensions to consume.
