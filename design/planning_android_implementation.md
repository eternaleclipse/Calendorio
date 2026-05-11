# Android Support for Calendorio

## Context

Calendorio is a keyboard-first, extension-driven calendar app running on Electron (desktop) and Browser (HTTP server) modes. Both share the same vanilla JS frontend via a `window.storageBackend` abstraction layer (16 methods). The architecture is already designed for platform portability -- adding Android is a matter of creating a third backend implementation and adapting the UI for touch.

The user runs Arch Linux and has an Android phone. Build from Arch, deploy via ADB.

## Key Architectural Decision: In-Memory Cache for Synchronous readFile()

**The problem:** The storage layer (`storage/loaders.js`) calls `readFile()` synchronously. Electron uses Node.js; browser mode uses sync XHR to localhost. Android has neither.

**The solution:** Pre-load all known data files into a `Map` at startup via async Capacitor Filesystem reads. `readFile()` returns from the Map (synchronous). Writes update the Map immediately, then persist asynchronously. This is safe because:
- The set of files is bounded and small (events.json, calendars.json, settings.json, etc. -- typically < 500KB total)
- The frontend already has `async function init()` in `app.js:200` that we can await on

**The one-line core change:** Add `if (window.__capacitorReady) await window.__capacitorReady;` at the top of `app.js:init()`. On Electron/Browser, `window.__capacitorReady` is undefined, so `await undefined` is a no-op.

## Phase 1: Capacitor Project Scaffolding

**Goal:** APK that loads the frontend in a WebView. Proves the build chain works.

### New directory structure
```
calendorio/
  android/                    # Capacitor-generated Android project
  capacitor/                  # Capacitor config and backend
    capacitor.config.ts       # Points webDir to frontend/
    capacitor-backend.js      # The storageBackend implementation
    build-extensions.js       # Build-time extension manifest generator
```

### Capacitor plugins needed
| Plugin | Purpose |
|--------|---------|
| `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` | Core framework |
| `@capacitor/filesystem` | Read/write JSON data files |
| `@capacitor/app` | Back button, app lifecycle |
| `@capacitor/local-notifications` | Reminder notifications |
| `@capacitor/haptics` | Vibration feedback on long-press |
| `@capacitor/status-bar` | Match status bar to app theme |

### Entry point integration

The same guard pattern that Electron uses. In `frontend/index.html`:

```html
<script type="module" src="js/capacitor-backend.js"></script>  <!-- NEW -->
<script type="module" src="js/http-backend.js"></script>        <!-- existing -->
<script type="module" src="js/app.js"></script>                 <!-- existing -->
```

`capacitor-backend.js` detects `window.Capacitor` and sets `window.storageBackend`. Then `http-backend.js`'s existing guard (`if (!window.storageBackend)`) makes it a no-op. Identical to how Electron's preload wins over http-backend.

### Arch Linux build workflow

```bash
# One-time setup
sudo pacman -S android-tools jdk21-openjdk
# Install Android SDK via sdkmanager
export ANDROID_SDK_ROOT=~/Android/Sdk

# Development cycle
npm run android:sync     # npx cap sync android
npm run android:build    # cd android && ./gradlew assembleDebug
npm run android:deploy   # adb install ...debug.apk
npm run android:live     # npx cap run android --livereload --external
```

### Changes to existing files
- `frontend/index.html`: Add one `<script>` tag (no effect on desktop -- does nothing without Capacitor)
- `frontend/index.html`: Update viewport meta: `interactive-widget=resizes-content`
- `frontend/js/app.js:200`: Add `if (window.__capacitorReady) await window.__capacitorReady;`
- `package.json`: Add Capacitor devDependencies and `android:*` scripts

---

## Phase 2: The Capacitor Storage Backend

**Goal:** Fully functional calendar on Android -- create, edit, delete events, all 28 extensions load.

**File:** `frontend/js/capacitor-backend.js`

### Pseudocode

```javascript
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';

if (!window.Capacitor) { /* skip -- not on Android */ }
else {

const DATA_SUBDIR = 'calendorio/data';
const cache = new Map();       // relativePath -> string|null
const changeCallbacks = [];
let config = {};

// Same files as consts.js DATA_FILES
const KNOWN_FILES = [
  'events.json', 'calendars.json', 'settings.json',
  'deleted/events.json', 'deleted/calendars.json',
  'templates.json', 'keyboard_shortcuts.json', 'extensions.json',
];

// ── Cache init (async, awaited by app.js) ──

async function initCache() {
  await Filesystem.mkdir({ path: DATA_SUBDIR, directory: Directory.Documents, recursive: true });
  await Filesystem.mkdir({ path: `${DATA_SUBDIR}/deleted`, directory: Directory.Documents, recursive: true });

  for (const f of KNOWN_FILES) {
    try {
      const { data } = await Filesystem.readFile({
        path: `${DATA_SUBDIR}/${f}`, directory: Directory.Documents, encoding: Encoding.UTF8 });
      cache.set(f, data);
    } catch { cache.set(f, null); }
  }
}

// ── Sync reads from cache ──
function readFile(relativePath) {
  return cache.get(relativePath) ?? null;
}

// ── Async writes: update cache + persist ──
async function writeFileAtomic(relativePath, data) {
  cache.set(relativePath, data);
  await Filesystem.writeFile({
    path: `${DATA_SUBDIR}/${relativePath}`,
    directory: Directory.Documents, data, encoding: Encoding.UTF8, recursive: true });
}

// ── File watching: poll + refresh on app resume ──
let pollId = null;

async function refreshCache() {
  const changed = [];
  for (const f of KNOWN_FILES) {
    try {
      const { data } = await Filesystem.readFile({
        path: `${DATA_SUBDIR}/${f}`, directory: Directory.Documents, encoding: Encoding.UTF8 });
      if (data !== cache.get(f)) { cache.set(f, data); changed.push(f); }
    } catch {
      if (cache.get(f) !== null) { cache.set(f, null); changed.push(f); }
    }
  }
  for (const f of changed)
    for (const cb of changeCallbacks) cb(f);
}

function startWatching() {
  if (pollId) return;
  pollId = setInterval(refreshCache, config.android_poll_interval_ms ?? 30000);
  CapApp.addListener('appStateChange', ({ isActive }) => { if (isActive) refreshCache(); });
}

// ── Extension URLs (relative paths -- served by Capacitor's web server) ──
function getExtensionUrls() {
  // Build-time manifest embedded in index.html, or hardcoded fallback
  try {
    return JSON.parse(document.getElementById('android-extension-manifest')?.textContent || '[]');
  } catch { return BUILTIN_MANIFEST; }
}

// ── Notifications ──
async function notify(title, body, options = {}) {
  await LocalNotifications.schedule({ notifications: [{
    title, body,
    id: options.replaceId ?? Math.floor(Math.random() * 0x7FFFFFFF),
    schedule: { at: new Date() },
  }] });
}

// ── Set the backend ──
window.storageBackend = {
  getPlatform:     () => 'android',
  getDataDir:      () => DATA_SUBDIR,
  getConfig:       () => ({ ...config }),
  saveConfig(newConfig) { Object.assign(config, newConfig); /* persist async */ },
  readFile,
  writeFileAtomic,
  startWatching,
  onFileChanged:              (cb) => changeCallbacks.push(cb),
  removeFileChangedListener:  (cb) => { const i = changeCallbacks.indexOf(cb); if (i !== -1) changeCallbacks.splice(i, 1); },
  getExtensionUrls,
  notify,
  appendLog(line) { console.log(`[calendorio] ${line}`); /* batch flush to disk */ },
  isDebugMode: () => false,
};

window.__capacitorReady = (async () => { await initCache(); })();
} // end Capacitor guard
```

### Extension loading on Android

Extensions are discovered at build time and embedded as a JSON manifest. The URLs are relative paths like `js/extensions/undo/main.js`. Capacitor's web server serves `frontend/` as the root, so `import('js/extensions/undo/main.js')` works natively. CSS files similarly resolve. **No Blob URLs or custom protocols needed.**

Build script `capacitor/build-extensions.js`:
- Scans `frontend/js/extensions/*/config.json`
- Runs the same topological sort as `utils/extensions-loader.js`
- Outputs JSON array of `{ entry, url, cssUrl }` objects
- Embeds into `index.html` as `<script type="application/json" id="android-extension-manifest">`

### Data directory

Android: `Documents/calendorio/data/` (via `Directory.Documents`)
Syncthing can sync this folder bidirectionally with `~/.calendorio/data/` on desktop.

---

## Phase 3: Touch Interaction Layer

**Goal:** Long-press context menus, swipe navigation, finger-sized targets.

### 3a. Long-press for context menus

**New extension:** `frontend/js/extensions/touch_input/main.js`

This is an extension (not core) because it adds a new input modality. Dependency: `context_menu`.

Verified: `context_menu/main.js:40` handles both trusted (right-click) and non-trusted (dispatched) events. Line 44: `const fromKeyboard = !e.isTrusted` distinguishes but accepts both. The keyboard action at line 32 already dispatches synthetic contextmenu events, proving the pattern works.

```javascript
export function activate(calendar) {
  if (calendar.getPlatform() !== 'android' &&
      !calendar.getSettings('touch_input_force_enable')) return;

  const LONG_PRESS_MS = calendar.getSettings('long_press_delay_ms') ?? 500;
  const MOVE_TOL = calendar.getSettings('long_press_move_tolerance_px') ?? 10;
  const container = document.getElementById('calendar-container');

  let timer = null, startPos = null, fired = false;

  container.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    startPos = { x: e.clientX, y: e.clientY };
    fired = false;
    timer = setTimeout(() => {
      fired = true;
      // Haptic feedback via Capacitor
      import('@capacitor/haptics').then(m => m.Haptics.impact({ style: 'Medium' })).catch(() => {});
      // Dispatch contextmenu at touch position
      const target = document.elementFromPoint(e.clientX, e.clientY) || e.target;
      target.dispatchEvent(new PointerEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
    }, LONG_PRESS_MS);
  });

  container.addEventListener('pointermove', (e) => {
    if (!startPos || e.pointerType !== 'touch') return;
    if (Math.abs(e.clientX - startPos.x) > MOVE_TOL || Math.abs(e.clientY - startPos.y) > MOVE_TOL) {
      clearTimeout(timer); timer = null;
    }
  });

  container.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return;
    clearTimeout(timer); timer = null;
    if (fired) { e.preventDefault(); fired = false; }
    startPos = null;
  });
}
```

### 3b. Swipe gesture navigation

In the same `touch_input` extension. Horizontal swipe fires existing `nav.next` / `nav.previous` actions:

```javascript
// Within activate():
let swipeStart = null;
const THRESHOLD = calendar.getSettings('swipe_threshold_px') ?? 50;
const MAX_TIME = calendar.getSettings('swipe_max_time_ms') ?? 500;

container.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  swipeStart = { x: e.clientX, y: e.clientY, t: Date.now() };
});

container.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch' || !swipeStart || fired) return;
  const dx = e.clientX - swipeStart.x;
  const dt = Date.now() - swipeStart.t;
  swipeStart = null;
  if (dt > MAX_TIME || Math.abs(dx) < THRESHOLD) return;
  if (Math.abs(dx) < Math.abs(e.clientY - swipeStart?.y ?? 0)) return;  // vertical
  calendar.fireAction(dx > 0 ? 'nav.previous' : 'nav.next');
});
```

### 3c. Touch target enlargement

**New file:** `frontend/css/android.css` (imported in `main.css`, all rules scoped to `[data-platform="android"]`)

The `data-platform` attribute is already set by `initPlatform()` in `util/platform.js`.

```css
[data-platform="android"] .event-block .resize-handle-top,
[data-platform="android"] .event-block .resize-handle-bottom { height: 24px; }
[data-platform="android"] .resize-handle-top { top: -6px; }
[data-platform="android"] .resize-handle-bottom { bottom: -6px; }
[data-platform="android"] .event-block { min-height: 28px; }
[data-platform="android"] .context-menu-item { padding: 12px 16px; min-height: 48px; }
[data-platform="android"] .btn { min-height: 44px; min-width: 44px; }
[data-platform="android"] .header-bar button { min-width: 44px; min-height: 44px; }
```

### 3d. Drag threshold

The existing drag extension (`extensions/drag/main.js:16`) reads `drag_threshold_px` from settings (default 4px). On Android, this should be 8-12px to distinguish taps from drags on imprecise touch. Set as a platform-specific default in the Capacitor backend's initial settings seed.

The drag extension already uses Pointer Events (`pointerdown/move/up`), which work natively with touch. **No changes needed to the drag extension itself.**

---

## Phase 4: Mobile-Optimized UI

### 4a. Bottom action bar

**New extension:** `frontend/js/extensions/bottom_bar/main.js`

```javascript
export function activate(calendar) {
  if (calendar.getPlatform() !== 'android') return;

  const bar = document.createElement('nav');
  bar.className = 'bottom-bar';

  const actions = [
    { icon: '+', label: 'New',    fn: () => calendar.fireAction('event.create-now') },
    { icon: 'T', label: 'Today',  fn: () => calendar.fireAction('nav.today') },
    { icon: 'V', label: 'Views',  fn: () => calendar.fireAction('view.switcher') },
    { icon: 'S', label: 'Search', fn: () => calendar.fireAction('search.toggle') },
    { icon: '\u2261', label: 'More', fn: () => calendar.fireAction('command-palette.open') },
  ];

  for (const a of actions) {
    const btn = document.createElement('button');
    btn.className = 'bottom-bar-btn';
    btn.innerHTML = `<span class="bb-icon">${a.icon}</span><span class="bb-label">${a.label}</span>`;
    btn.addEventListener('click', a.fn);
    bar.appendChild(btn);
  }

  document.getElementById('app').appendChild(bar);
  document.documentElement.style.setProperty('--bottom-bar-height', '56px');
}
```

All buttons delegate to existing registered actions -- zero coupling to extension internals.

### 4b. Default view on phone

In the Capacitor backend's initial settings seed, set `default_view: 'day'`. The existing `ndayCount` already adapts: `app.js:167` has `isNarrowScreen() ? 3 : 5`.

### 4c. Full-screen dialogs on phone

```css
[data-platform="android"] .modal {
  width: 100vw; height: 100vh; max-width: 100vw;
  border-radius: 0; padding: 16px;
}
[data-platform="android"] .modal-header { padding-top: env(safe-area-inset-top); }
```

### 4d. Virtual keyboard handling

```javascript
// In touch_input extension
document.addEventListener('focusin', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
    setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  }
});
```

### 4e. Disable hover-dependent UI on Android

The `detail_tooltip` extension should early-return on Android:
```javascript
if (calendar.getPlatform() === 'android') return;
```
Or gate on a setting `enable_hover_tooltips` (default: true on desktop, false on Android).

---

## Phase 5: Android Platform Features

### 5a. Back button

Priority chain (in `capacitor-backend.js` or `touch_input` extension):

```javascript
import { App as CapApp } from '@capacitor/app';

CapApp.addListener('backButton', () => {
  // 1. Context menu open?
  if (calendar.isContextMenuOpen()) { calendar.closeContextMenu(); return; }
  // 2. Modal open?
  const overlay = document.getElementById('modal-overlay');
  if (overlay && !overlay.classList.contains('hidden')) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return;
  }
  // 3. Sidebar open?
  const sidebar = document.getElementById('calendar-panel');
  if (sidebar?.classList.contains('open')) { sidebar.classList.remove('open'); return; }
  // 4. Event selected?
  if (calendar.getState('selectedEventId')) { calendar.selectEvent(null); return; }
  // 5. Minimize
  CapApp.minimizeApp();
});
```

### 5b. App lifecycle

Already handled: `appStateChange` listener in `startWatching()` refreshes cache on resume. Additionally flush logs when going to background.

### 5c. Notifications

Capacitor backend's `notify()` uses `@capacitor/local-notifications`. Request permission at startup:
```javascript
const { display } = await LocalNotifications.checkPermissions();
if (display !== 'granted') await LocalNotifications.requestPermissions();
```

### 5d. External keyboard

The entire keyboard system (`keyboard.js`) is DOM-based -- `keydown` on `document`. External Bluetooth keyboards on Android fire standard `KeyboardEvent`s. **Full keyboard shortcut support works out of the box.** The zone system, action registry, combo parsing all function identically.

---

## Phase 6: Syncthing Integration

Primarily configuration, not code. Data lives in `Documents/calendorio/data/` on Android. Syncthing Android syncs this with `~/.calendorio/data/` on desktop.

**Code support:**
1. Polling from Phase 2 detects Syncthing changes
2. Ignore `.sync-conflict-*` files in `refreshCache()`
3. Pull-to-refresh gesture (touch_input extension) triggers explicit `refreshCache()`
4. Optional sync status indicator in header

---

## Phase 7: Settings

Following "everything is a setting" principle. All new Android settings:

| Setting | Default | Type |
|---------|---------|------|
| `long_press_delay_ms` | 500 | number (200-1500) |
| `long_press_move_tolerance_px` | 10 | number (5-30) |
| `swipe_threshold_px` | 50 | number (20-150) |
| `swipe_max_time_ms` | 500 | number (200-1000) |
| `touch_input_force_enable` | false | checkbox |
| `android_poll_interval_ms` | 30000 | number (5000-300000) |
| `android_refresh_on_resume` | true | checkbox |

Registered via `calendar.registerSettings()` in each extension. Settings only visible on Android (or when `touch_input_force_enable` is true).

---

## Summary: Changes to Existing Files

| File | Change | Risk |
|------|--------|------|
| `frontend/index.html` | 1 script tag + viewport meta | Zero -- guards prevent any desktop effect |
| `frontend/js/app.js:200` | 1 line: `if (window.__capacitorReady) await window.__capacitorReady;` | Zero -- `await undefined` is no-op |
| `frontend/css/main.css` | 1 import: `@import url('./android.css');` | Zero -- all rules scoped to `[data-platform="android"]` |
| `frontend/js/extensions/meta_base/config.json` | Add `touch_input`, `bottom_bar` to dependencies | Zero -- extensions detect platform and no-op on desktop |
| `package.json` | Capacitor devDependencies + scripts | Zero -- devDependencies don't affect runtime |

**Total lines changed in existing files: ~10-15. Everything else is new files.**

## New Files

| File | Purpose |
|------|---------|
| `frontend/js/capacitor-backend.js` | storageBackend implementation (in-memory cache + Capacitor FS) |
| `frontend/css/android.css` | Touch targets, bottom bar, full-screen dialogs |
| `frontend/js/extensions/touch_input/{main.js,config.json}` | Long-press, swipe, gesture handling |
| `frontend/js/extensions/bottom_bar/{main.js,config.json,style.css}` | Mobile bottom navigation bar |
| `capacitor/capacitor.config.ts` | Capacitor project config |
| `capacitor/build-extensions.js` | Build-time extension manifest generator |
| `android/` | Generated Capacitor Android project |

## Implementation Order

1. **Phase 1** -- Capacitor scaffolding, build chain, blank APK
2. **Phase 2** -- Storage backend (app becomes functional on Android)
3. **Phase 5a** -- Back button (quick win, huge UX improvement)
4. **Phase 3a** -- Long-press context menus (essential usability)
5. **Phase 3c** -- Touch targets (CSS-only, high impact)
6. **Phase 4a** -- Bottom bar (discoverability for touch users)
7. **Phase 3b** -- Swipe navigation
8. **Phase 4b-e** -- Mobile UI polish
9. **Phase 6** -- Syncthing sync
10. **Phase 7** -- Settings pass

## Verification Plan

1. Build APK on Arch: `npm run android:sync && npm run android:build`
2. Install on phone: `adb install ...debug.apk`
3. Verify: app launches, create/edit/delete events, data persists across restart
4. Verify: all 28 extensions load (check browser console via `chrome://inspect`)
5. Verify: long-press opens context menu, swipe navigates, back button chain works
6. Verify: external Bluetooth keyboard shortcuts work
7. Verify: Syncthing sync -- create event on desktop, appears on phone
8. Verify: notifications fire for reminders
9. Verify: landscape rotation works

## Risks and Mitigations

1. **ES modules in WebView**: Android 7+ (Chrome 61+) supports ES modules and `import()`. Set `minSdkVersion 24` in gradle.
2. **Relative URL import()**: Capacitor serves `frontend/` as web root. Relative paths like `js/extensions/undo/main.js` resolve correctly against `capacitor://localhost/`.
3. **Cache before first read**: `window.__capacitorReady` promise is awaited before any storage access. Fail-safe on non-Capacitor platforms.
4. **Non-atomic writes**: Capacitor `writeFile` isn't atomic (no tmp+rename). For single-device use this is fine. Syncthing conflict files are handled via filtering.
5. **Memory**: Cache typically < 500KB. Negligible on modern phones.
