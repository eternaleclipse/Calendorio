# Planning: Android Adaptation

## What the Code Has (Good Foundations)

**1. `storageBackend` abstraction** — The entire frontend calls a single interface: `readFile`, `writeFileAtomic`, `onFileChanged`, `notify`, `getExtensionUrls`, `getPlatform`, `getConfig`, `saveConfig`. Implement those ~8 methods on Android and the frontend works.

**2. Pointer events everywhere** — All interaction uses `pointerdown`, `pointermove`, `pointerup` (W3C standard). No mouse-specific code. Touch works at the event level.

**3. CSS responsive breakpoint at 768px** — Sidebar hides, panels slide, modals scale. The bones of a mobile layout exist.

**4. Notifications already abstracted** — `platform-notify.js` is a pluggable layer. Adding an Android implementation (Capacitor Local Notifications) is a clean swap.

**5. Design principle: local files synced via Dropbox/Syncthing** — Android keeps file-based storage, synced to PC via Dropbox or Syncthing. This means Android is NOT a sync problem — it's just a new `storageBackend` on a new platform. The hard sync questions (conflict resolution, bidirectional push/pull, etags) stay in the Gmail integration problem, not here.

**6. Zone system maps directly to gesture dispatch** — The keyboard zone system already maps "where focus is" to "what actions are available." The input layer changes, the dispatch doesn't:

```
Desktop:  keyboard event → check zone → dispatch action
Android:  gesture event  → check zone → dispatch action
```

The action registry, the zone hierarchy, the dispatch loop — all reusable. A gesture recognizer emits the same action names the keyboard system does.

---

## What the Code Reveals as Hard Problems

### Problem 1: `readFile` is Synchronous Everywhere

The current code calls `readFile()` synchronously — in `load()`, `updateEvent()`, extension `readDataFile()`, everywhere. Capacitor Filesystem is async-only.

### Problem 2: Touch Targets Are Desktop-Sized

Resize handles are 12px tall. Drag-to-create requires pixel-level precision. The time grid slots are fine for a mouse but tight for fingers.

### Problem 3: Context Menus Are Right-Click Only

The `context_menu` extension shows menus on the `contextmenu` event. Android has no right-click.

### Problem 4: Extension Discovery Scans the Filesystem

`extensions-loader.js` uses `fs.readdirSync` to discover extensions. Capacitor bundles web assets — there's no filesystem to scan at runtime.

### Problem 5: File Watcher Doesn't Exist on Mobile

Capacitor has no `fs.watch()`. When Syncthing syncs files in the background, the app won't know until something tells it to reload.

### Problem 6: The Responsive Layout is Minimal

The 768px breakpoint hides the sidebar and scales modals. But there's no mobile-specific navigation (bottom bar, sheets, etc.), no swipe-to-navigate, no mobile dialog patterns.

### Problem 7: Python CLI is Desktop-Only

The CLI shares the same JSON data files and provides `add`, `edit`, `delete`, `import`, `export`. It won't exist on Android — and doesn't need to.

---

## Decisions Already Made

- **Capacitor** for the native shell (WebView + native APIs)
- **Local file storage** synced via Dropbox/Syncthing — not a new sync protocol
- **Long-press** replaces right-click for context menus
- **Zones stay** — gesture input feeds into the existing zone dispatch system
- **Python CLI** is not part of Android
- **Screen-third gestures** as an additional input layer (see below)

---

## Implementation Ideas

### Solving Problem 1: Async Storage via Memory Cache

Preload all JSON files into an in-memory cache at startup. Reads are synchronous (from cache). Writes flush to Capacitor Filesystem async and update the cache immediately.

```javascript
// capacitor-backend.js — implements window.storageBackend

import { Filesystem, Directory } from '@capacitor/filesystem';

const cache = new Map();  // relativePath → string content

async function initCache() {
  const files = [
    'events.json', 'calendars.json', 'settings.json',
    'deleted/events.json', 'deleted/calendars.json',
    'templates.json', 'keyboard_shortcuts.json',
  ];
  for (const f of files) {
    try {
      const result = await Filesystem.readFile({
        path: `calendorio/${f}`,
        directory: Directory.Documents,
        encoding: 'utf8',
      });
      cache.set(f, result.data);
    } catch {
      cache.set(f, null);  // file doesn't exist yet
    }
  }
}

// Synchronous — reads from cache
function readFile(relativePath) {
  return cache.get(relativePath) ?? null;
}

// Async write — updates cache immediately, flushes to disk async
async function writeFileAtomic(relativePath, data) {
  cache.set(relativePath, data);  // instant for UI
  await Filesystem.writeFile({
    path: `calendorio/${relativePath}`,
    directory: Directory.Documents,
    data,
    encoding: 'utf8',
    recursive: true,
  });
}
```

Data sizes are small (a few MB at most), so the memory footprint is negligible.

---

### Solving Problem 2: Larger Touch Targets

CSS-only fix driven by platform detection:

```css
[data-platform="android"] .resize-handle-top,
[data-platform="android"] .resize-handle-bottom {
  height: 24px;        /* up from 12px */
  margin: -12px 0;     /* extend hit area without shifting visuals */
}

[data-platform="android"] .event-block {
  min-height: 28px;    /* ensure tappable even for short events */
}

[data-platform="android"] .time-slot {
  min-height: 48px;    /* Material Design minimum touch target */
}
```

The `data-platform` attribute is already set by `initPlatform()` — the hook is there.

---

### Solving Problem 3: Long-Press for Context Menus

Register a pointer-based long-press detector that emits `contextmenu`:

```javascript
// In a new gesture extension or in the context_menu extension itself

function enableLongPress(container, { delay = 500 } = {}) {
  let timer = null;
  let startPos = null;

  container.addEventListener('pointerdown', (e) => {
    startPos = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      // Only if finger hasn't moved much
      container.dispatchEvent(new PointerEvent('contextmenu', {
        bubbles: true,
        clientX: e.clientX,
        clientY: e.clientY,
        pointerId: e.pointerId,
      }));
    }, delay);
  });

  container.addEventListener('pointermove', (e) => {
    if (!startPos) return;
    const dx = e.clientX - startPos.x;
    const dy = e.clientY - startPos.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      clearTimeout(timer);  // moved too far — it's a drag, not a long-press
    }
  });

  container.addEventListener('pointerup', () => {
    clearTimeout(timer);
    startPos = null;
  });
}
```

The context menu extension already handles `contextmenu` events — it doesn't care how they were triggered.

---

### Solving Problem 4: Bundled Extension List

At build time, generate the extension manifest instead of scanning at runtime:

```javascript
// capacitor-backend.js

function getExtensionUrls() {
  // Hardcoded at build time (or generated by a build script)
  return [
    { entry: 'undo', url: '/js/extensions/undo/main.js', cssUrl: null },
    { entry: 'context_menu', url: '/js/extensions/context_menu/main.js', cssUrl: '/js/extensions/context_menu/style.css' },
    { entry: 'storage_area', url: '/js/extensions/storage_area/main.js', cssUrl: '/js/extensions/storage_area/style.css' },
    // ... all built-in extensions
  ];
  // No user extensions on Android (or: load from a known path if needed later)
}
```

Simpler than filesystem scanning, actually. User extensions can be a future consideration.

---

### Solving Problem 5: Reload on App Resume

No watcher needed. Reload when the app comes back to foreground — that's when Syncthing would have synced:

```javascript
import { App } from '@capacitor/app';

// In capacitor-backend.js or a mobile lifecycle extension
App.addListener('appStateChange', ({ isActive }) => {
  if (isActive) {
    // App resumed — files may have changed via Syncthing
    refreshCacheFromDisk().then(() => {
      for (const cb of changeCallbacks) cb('events.json');
    });
  }
});

async function refreshCacheFromDisk() {
  // Re-read all cached files, compare with current cache
  for (const [path, oldContent] of cache.entries()) {
    try {
      const result = await Filesystem.readFile({
        path: `calendorio/${path}`,
        directory: Directory.Documents,
        encoding: 'utf8',
      });
      if (result.data !== oldContent) {
        cache.set(path, result.data);
      }
    } catch { /* file was deleted externally */ }
  }
}
```

This covers the main case. Optional: a periodic poll (every 30s while active) for extra responsiveness.

---

### Solving Problem 6: Mobile-Specific UI Additions

This is UX work, not architecture. Key additions:

**Bottom action bar** — replaces keyboard shortcuts for common actions:

```
[ + Create ]  [ Today ]  [ Views ]  [ Search ]  [ Menu ]
```

**Swipe navigation** — handled via zone system:

```javascript
// gesture-input.js — translates gestures to zone-aware actions

function registerSwipeHandler(container) {
  let startX, startY, startTime;

  container.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
    startTime = Date.now();
  });

  container.addEventListener('pointerup', (e) => {
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const dt = Date.now() - startTime;

    if (dt > 500 || (Math.abs(dx) < 50 && Math.abs(dy) < 50)) return;  // not a swipe

    const direction = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');

    // Dispatch through the same zone system as keyboard
    const zone = getCurrentFocusedZone();
    dispatchGestureAction(zone, `swipe-${direction}`, e);
  });
}
```

**Screen-third gestures** — an additional input dimension:

The screen is vertically divided into thirds. A swipe's Y-origin determines which "region" it belongs to. This multiplies the gesture vocabulary:

```javascript
function getScreenRegion(clientY) {
  const third = window.innerHeight / 3;
  if (clientY < third) return 'top';
  if (clientY < third * 2) return 'middle';
  return 'bottom';
}

// In the swipe handler:
const region = getScreenRegion(startY);
dispatchGestureAction(zone, `swipe-${direction}-${region}`, e);

// Example mappings:
// swipe-left-top     (in mainView zone) → previous day
// swipe-left-middle  (in mainView zone) → previous week
// swipe-left-bottom  (in mainView zone) → previous month
// swipe-right-top    → next day
// swipe-up-middle    → scroll up
// swipe-down-bottom  → open storage area
```

Discoverability is a risk. Needs onboarding overlay or a gesture cheat-sheet accessible from the bottom bar.

---

## What's NOT Needed (Unlike Gmail Integration)

| Concern | Gmail Integration | Android Adaptation |
|---------|------------------|--------------------|
| Sync protocol | Must build from scratch | Not needed — Syncthing/Dropbox handles it |
| Conflict resolution | Must build per-field merge | File-level, same as desktop (last write wins) |
| External ID mapping | Must add to data model | Not needed — same event IDs |
| Batch operations | Must add to event-ops | Not needed — same write patterns |
| `updated_at` distinction | Must separate user vs sync | Not needed — same semantics |
| Remote deletion propagation | Must build bidirectional | Not needed — Syncthing propagates file deletes |
| Per-calendar settings | Must add for sync config | Not needed |

Android is a **platform problem**, not a **data problem**. The data model doesn't change at all.

---

## The Actual Work List

| Layer | What's needed | Size |
|-------|--------------|------|
| `capacitor-backend.js` | New `storageBackend` implementation with memory cache | Medium |
| Long-press | Pointer-based timer, emit `contextmenu` | Small |
| Touch targets | CSS overrides for `[data-platform="android"]` | Small |
| Extension bundling | Build-time manifest instead of fs scan | Small |
| App resume reload | Capacitor `appStateChange` listener | Small |
| Gesture input | Swipe recognizer feeding zone dispatch | Medium |
| Screen-third mapping | Region detection + action mapping | Small |
| Bottom action bar | Mobile navigation component | Medium |
| Mobile CSS | Dialog sheets, bottom bar, spacing adjustments | Medium |
| Capacitor project | Shell project, build config, app icons, splash | Medium |

No core data model changes. No changes to event-ops, calendar-ops, or the extension system. The `storageBackend` seam does its job.
