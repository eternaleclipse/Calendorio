# Android Support for Calendorio — Combined Implementation Plan

*Merged from `planning_android_adaptation.md` (design analysis) and `planning_android_implementation.md` (independent codebase exploration, Session 78). Both plans converged on the same architecture. This is the authoritative implementation reference.*

*Waterfall: no deferrals, no "later stage". We start with 0 Android support and end with full Android support.*

---

## Context

Calendorio runs on Electron (desktop) and Browser (HTTP server) modes. Both share the same vanilla JS frontend via a `window.storageBackend` abstraction (16 methods). Adding Android means creating a third backend implementation and adapting the UI for touch.

**Android is a platform problem, not a data problem.** The data model doesn't change. Syncthing handles sync. The `storageBackend` seam does its job.

User runs Arch Linux + Android phone. Build from Arch, deploy via ADB.

---

## Foundations Already in Place

1. **`storageBackend` abstraction** -- ~16 methods. Implement them on Android and the frontend works.
2. **Pointer events everywhere** -- All interaction uses `pointerdown/move/up`. Touch works at the event level.
3. **CSS responsive breakpoint at 768px** -- Sidebar hides, panels slide, modals scale.
4. **Notifications already abstracted** -- `platform-notify.js` has explicit Android TODO comment.
5. **Zone system maps directly to gesture dispatch** -- Same dispatch, different input.
6. **`data-platform` attribute** -- Already set by `initPlatform()`. CSS targets `[data-platform="android"]` immediately.
7. **Drag uses Pointer Events** -- Works with touch natively.
8. **Context menu accepts synthetic events** -- `context_menu/main.js:32` already dispatches synthetic `contextmenu` events, proving the long-press approach works.

---

## Key Architectural Decision: In-Memory Cache

**The problem:** `readFile()` is synchronous everywhere. Capacitor Filesystem is async-only.

**The solution:** Pre-load all known data files into a `Map` at startup. Reads return from the Map (synchronous). Writes update the Map immediately, then persist asynchronously.

Why this is safe:
- Files are bounded and small (~500KB total, a few MB at most)
- `app.js:init()` is already async -- one line awaits the cache warmup
- Cache-then-persist means the UI never waits for disk

**The one-line core change:**
```javascript
// app.js:init(), line 201 -- add before initPlatform()
if (window.__capacitorReady) await window.__capacitorReady;
```
On Electron/Browser, `window.__capacitorReady` is undefined, `await undefined` is a no-op.

---

## Step 1: Capacitor Scaffolding

**Goal:** APK that loads the frontend in a WebView. Proves the build chain.

### Directory structure
```
calendorio/
  android/                    # Capacitor-generated Android project
  capacitor/                  # Capacitor config + build tools
    capacitor.config.ts       # Points webDir to frontend/
    build-extensions.js       # Build-time extension manifest generator
  frontend/
    js/capacitor-backend.js   # NEW -- storageBackend implementation
    css/android.css            # NEW -- touch targets, mobile UI
    js/extensions/touch_input/ # NEW -- long-press, swipe, gestures
    js/extensions/bottom_bar/  # NEW -- mobile bottom navigation
```

### Capacitor plugins

| Plugin | Purpose |
|--------|---------|
| `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` | Core framework |
| `@capacitor/filesystem` | Read/write JSON data files + user extensions |
| `@capacitor/app` | Back button, app lifecycle |
| `@capacitor/local-notifications` | Reminder notifications |
| `@capacitor/haptics` | Vibration on long-press |
| `@capacitor/status-bar` | Match status bar to app theme |

### Entry point integration

Same guard pattern as Electron. In `frontend/index.html`:

```html
<script type="module" src="js/capacitor-backend.js"></script>  <!-- NEW -->
<script type="module" src="js/http-backend.js"></script>        <!-- existing -->
<script type="module" src="js/app.js"></script>                 <!-- existing -->
```

`capacitor-backend.js` detects `window.Capacitor` and sets `window.storageBackend`. Then `http-backend.js`'s guard (`if (!window.storageBackend)`) makes it a no-op.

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

---

## Step 2: The Capacitor Storage Backend

**Goal:** Fully functional calendar on Android -- CRUD events, all extensions load (built-in + user).

**File:** `frontend/js/capacitor-backend.js`

```javascript
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';

if (!window.Capacitor) { /* skip -- not on Android */ }
else {

const DATA_SUBDIR = 'calendorio/data';
const USER_EXT_SUBDIR = 'calendorio/extensions';
const cache = new Map();       // relativePath -> string|null
const changeCallbacks = [];
let config = {};

const KNOWN_FILES = [
  'events.json', 'calendars.json', 'settings.json',
  'deleted/events.json', 'deleted/calendars.json',
  'templates.json', 'keyboard_shortcuts.json', 'extensions.json',
];

// ── Cache init (async, awaited by app.js) ──────────────────────────────────

async function initCache() {
  await Filesystem.mkdir({
    path: DATA_SUBDIR, directory: Directory.Documents, recursive: true });
  await Filesystem.mkdir({
    path: `${DATA_SUBDIR}/deleted`, directory: Directory.Documents, recursive: true });
  await Filesystem.mkdir({
    path: `${DATA_SUBDIR}/logs`, directory: Directory.Documents, recursive: true });
  await Filesystem.mkdir({
    path: USER_EXT_SUBDIR, directory: Directory.Documents, recursive: true });

  for (const f of KNOWN_FILES) {
    try {
      const { data } = await Filesystem.readFile({
        path: `${DATA_SUBDIR}/${f}`,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
      cache.set(f, data);
    } catch {
      cache.set(f, null);
    }
  }
}

// ── Sync reads from cache ──────────────────────────────────────────────────

function readFile(relativePath) {
  return cache.get(relativePath) ?? null;
}

// ── Async writes: update cache immediately, flush to disk ──────────────────

async function writeFileAtomic(relativePath, data) {
  cache.set(relativePath, data);
  await Filesystem.writeFile({
    path: `${DATA_SUBDIR}/${relativePath}`,
    directory: Directory.Documents,
    data,
    encoding: Encoding.UTF8,
    recursive: true,
  });
}

// ── File watching: poll + refresh on app resume ────────────────────────────

let pollId = null;

async function refreshCache() {
  const changed = [];
  for (const f of KNOWN_FILES) {
    if (f.includes('.sync-conflict-')) continue;
    try {
      const { data } = await Filesystem.readFile({
        path: `${DATA_SUBDIR}/${f}`,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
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
  const intervalMs = config.android_poll_interval_ms ?? 30000;
  pollId = setInterval(refreshCache, intervalMs);
  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) refreshCache();
    else flushLogs();
  });
}

// ── Extension URLs ─────────────────────────────────────────────────────────
// Built-in: relative paths to bundled web assets (resolved by Capacitor's server)
// User: served at /user-ext/* via native shouldInterceptRequest handler
//       (see UserExtPathHandler.kt below -- intercepts WebView requests and
//        serves files from Documents/calendorio/extensions/ on the fly)
//
// Why not Blob URLs? User extensions can have multiple JS files that import
// each other with relative paths. Blob URLs have no directory context, so
// `import './utils.js'` from a Blob URL fails. The native handler gives
// user extensions real URL paths where relative imports resolve naturally.

async function getExtensionUrls() {
  // 1. Built-in extensions from build-time manifest
  let builtIn = [];
  try {
    builtIn = JSON.parse(
      document.getElementById('android-extension-manifest')?.textContent || '[]'
    );
  } catch { builtIn = BUILTIN_MANIFEST; }

  // 2. User extensions discovered from filesystem
  //    Files served via /user-ext/* by native handler (no JS file reading needed)
  const userExts = await discoverUserExtensions();

  return [...builtIn, ...userExts];
}

async function discoverUserExtensions() {
  const results = [];
  try {
    const { files } = await Filesystem.readdir({
      path: USER_EXT_SUBDIR,
      directory: Directory.Documents,
    });

    for (const entry of files) {
      if (entry.type !== 'directory') continue;
      const extPath = `${USER_EXT_SUBDIR}/${entry.name}`;

      // Read config.json to verify it's an extension
      try {
        const { data } = await Filesystem.readFile({
          path: `${extPath}/config.json`,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
        });
        JSON.parse(data);  // validate JSON
      } catch { continue; }  // no config.json = not an extension

      // URLs point to the native handler -- no need to read file contents here.
      // The WebView's shouldInterceptRequest serves them from disk on demand.
      // Relative imports within the extension (import './utils.js') resolve
      // naturally against /user-ext/ext_name/, so multi-file extensions work.
      results.push({
        entry: entry.name,
        url: `/user-ext/${entry.name}/main.js`,
        cssUrl: `/user-ext/${entry.name}/style.css`,
        // cssUrl is fine even if style.css doesn't exist -- the CSS loader
        // already handles 404/timeout gracefully (5s timeout, warn, continue)
      });
    }
  } catch { /* directory doesn't exist or empty */ }
  return results;
}

// ── Notifications ──────────────────────────────────────────────────────────

async function notify(title, body, options = {}) {
  const { display } = await LocalNotifications.checkPermissions();
  if (display !== 'granted') await LocalNotifications.requestPermissions();
  await LocalNotifications.schedule({
    notifications: [{
      title, body,
      id: options.replaceId ?? Math.floor(Math.random() * 0x7FFFFFFF),
      schedule: { at: new Date() },
    }],
  });
}

// ── Logging ────────────────────────────────────────────────────────────────

const logLines = [];

function appendLog(line) {
  logLines.push(line);
  console.log(`[calendorio] ${line}`);
  if (logLines.length >= 50) flushLogs();
}

async function flushLogs() {
  if (logLines.length === 0) return;
  const batch = logLines.splice(0);
  const dateStr = new Date().toISOString().split('T')[0];
  try {
    await Filesystem.appendFile({
      path: `${DATA_SUBDIR}/logs/calendorio-${dateStr}.log`,
      directory: Directory.Documents,
      data: batch.join('\n') + '\n',
      encoding: Encoding.UTF8,
    });
  } catch { /* best effort */ }
}

// ── Set the backend ────────────────────────────────────────────────────────

window.storageBackend = {
  getPlatform:     () => 'android',
  getDataDir:      () => DATA_SUBDIR,
  getConfig:       () => ({ ...config }),
  saveConfig(newConfig) {
    Object.assign(config, newConfig);
    Filesystem.writeFile({
      path: `${DATA_SUBDIR}/../config.json`,
      directory: Directory.Documents,
      data: JSON.stringify(config, null, 2),
      encoding: Encoding.UTF8,
    }).catch(() => {});
  },
  readFile,
  writeFileAtomic,
  startWatching,
  onFileChanged:              (cb) => changeCallbacks.push(cb),
  removeFileChangedListener:  (cb) => {
    const i = changeCallbacks.indexOf(cb);
    if (i !== -1) changeCallbacks.splice(i, 1);
  },
  getExtensionUrls,
  notify,
  appendLog,
  isDebugMode: () => false,
};

window.__capacitorReady = (async () => {
  await loadConfig();
  await initCache();
})();

} // end Capacitor guard
```

### Extension loading

**Built-in extensions:** Bundled into the APK as web assets. Build script `capacitor/build-extensions.js` scans `frontend/js/extensions/*/config.json`, runs topological sort, outputs a JSON manifest embedded in `index.html`. Relative URLs like `js/extensions/undo/main.js` resolve against Capacitor's web server root.

**User extensions:** Discovered at runtime from `Documents/calendorio/extensions/`. Served to the WebView via a native `shouldInterceptRequest` handler at `/user-ext/*`. This is necessary because user extensions can contain multiple JS files that import each other with relative paths -- Blob URLs have no directory context and break relative imports.

The native handler is ~30 lines of Kotlin:

```kotlin
// android/app/src/main/java/.../UserExtPathHandler.kt

import android.os.Environment
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebViewClient
import java.io.File
import java.io.FileInputStream

class UserExtPathHandler : WebViewClient() {

    private val extDir by lazy {
        File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
            "calendorio/extensions"
        )
    }

    override fun shouldInterceptRequest(
        view: android.webkit.WebView,
        request: WebResourceRequest
    ): WebResourceResponse? {
        val path = request.url.path ?: return null
        if (!path.startsWith("/user-ext/")) return null

        val relPath = path.removePrefix("/user-ext/")
        val file = File(extDir, relPath)

        // Security: prevent path traversal
        if (!file.canonicalPath.startsWith(extDir.canonicalPath)) return null
        if (!file.exists()) return null

        val mime = when {
            relPath.endsWith(".js")   -> "text/javascript"
            relPath.endsWith(".css")  -> "text/css"
            relPath.endsWith(".json") -> "application/json"
            else -> "application/octet-stream"
        }
        return WebResourceResponse(mime, "UTF-8", FileInputStream(file))
    }
}
```

How it works:
- `import('/user-ext/my_ext/main.js')` is intercepted by the handler
- `main.js` does `import { helper } from './utils.js'` -- browser resolves to `/user-ext/my_ext/utils.js`
- The handler serves that from `Documents/calendorio/extensions/my_ext/utils.js`
- Arbitrarily deep relative imports work: subdirectories, re-exports, the full module graph
- No Blob URLs, no import rewriting, no temp files, zero memory overhead

User extensions sync via Syncthing just like data files -- create an extension on desktop in `~/.calendorio/extensions/`, Syncthing delivers it to `Documents/calendorio/extensions/` on Android. Extensions are loaded once at startup (they don't change at runtime).

### Data directory

Android: `Documents/calendorio/data/` (via `Directory.Documents`)
User extensions: `Documents/calendorio/extensions/`
Both sync bidirectionally with desktop via Syncthing.

---

## Step 3: Touch Targets (CSS)

**File:** `frontend/css/android.css` (all rules scoped to `[data-platform="android"]`)

```css
[data-platform="android"] .event-block .resize-handle-top,
[data-platform="android"] .event-block .resize-handle-bottom {
  height: 24px;        /* up from 12px */
}
[data-platform="android"] .resize-handle-top  { top: -6px; }
[data-platform="android"] .resize-handle-bottom { bottom: -6px; }
[data-platform="android"] .event-block { min-height: 28px; }
[data-platform="android"] .time-slot { min-height: 48px; }
[data-platform="android"] .context-menu-item {
  padding: 12px 16px; min-height: 48px;
  display: flex; align-items: center;
}
[data-platform="android"] .btn { min-height: 44px; min-width: 44px; }
[data-platform="android"] .header-bar button { min-width: 44px; min-height: 44px; }
```

Drag threshold: set `drag_threshold_px` to 10 in the Capacitor backend's initial settings seed (desktop default is 4). No code change to drag extension.

---

## Step 4: Touch Input Extension

**New extension:** `frontend/js/extensions/touch_input/main.js` (depends on `context_menu`)

This is an extension (not core) because it adds a new input modality without changing the existing input chain. Correct dependency direction.

### Long-press context menus

```javascript
export function activate(calendar) {
  if (calendar.getPlatform() !== 'android' &&
      !calendar.getSettings('touch_input_force_enable')) return;

  const LONG_PRESS_MS = calendar.getSettings('long_press_delay_ms');
  const MOVE_TOL = calendar.getSettings('long_press_move_tolerance_px');

  function enableLongPress(container) {
    let timer = null, startPos = null, fired = false;

    container.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      startPos = { x: e.clientX, y: e.clientY };
      fired = false;
      timer = setTimeout(() => {
        fired = true;
        import('@capacitor/haptics')
          .then(m => m.Haptics.impact({ style: 'Medium' })).catch(() => {});
        const target = document.elementFromPoint(e.clientX, e.clientY) || e.target;
        target.dispatchEvent(new PointerEvent('contextmenu', {
          bubbles: true, cancelable: true,
          clientX: e.clientX, clientY: e.clientY,
        }));
      }, LONG_PRESS_MS);
    });

    container.addEventListener('pointermove', (e) => {
      if (!startPos || e.pointerType !== 'touch') return;
      if (Math.abs(e.clientX - startPos.x) > MOVE_TOL ||
          Math.abs(e.clientY - startPos.y) > MOVE_TOL) {
        clearTimeout(timer); timer = null;
      }
    });

    container.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch') return;
      clearTimeout(timer); timer = null;
      if (fired) { e.preventDefault(); fired = false; }
      startPos = null;
    });

    container.addEventListener('pointercancel', () => {
      clearTimeout(timer); timer = null; startPos = null;
    });
  }

  enableLongPress(document.getElementById('calendar-container'));
  const rp = document.getElementById('right-panel');
  if (rp) enableLongPress(rp);
```

### Swipe navigation with screen-third regions

Horizontal swipe fires existing registered actions via `calendar.fireAction()`. The Y-origin determines which "region" is active -- top third = day, middle third = week/nday, bottom third = month:

```javascript
  const THRESHOLD = calendar.getSettings('swipe_threshold_px');
  const MAX_TIME = calendar.getSettings('swipe_max_time_ms');
  const USE_THIRDS = calendar.getSettings('screen_third_gestures_enabled');

  function getScreenRegion(clientY) {
    const third = window.innerHeight / 3;
    if (clientY < third) return 'top';
    if (clientY < third * 2) return 'middle';
    return 'bottom';
  }

  const regionActionMap = {
    'left-top':     'nav.next',
    'right-top':    'nav.previous',
    'left-middle':  'nav.next-unit',
    'right-middle': 'nav.previous-unit',
    'left-bottom':  'nav.next-month',
    'right-bottom': 'nav.previous-month',
  };

  function enableSwipe(container) {
    let start = null;

    container.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      start = { x: e.clientX, y: e.clientY, t: Date.now() };
    });

    container.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch' || !start || fired) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const dt = Date.now() - start.t;
      const sy = start.y;
      start = null;
      if (dt > MAX_TIME) return;
      if (Math.abs(dx) < THRESHOLD) return;
      if (Math.abs(dx) < Math.abs(dy)) return;

      if (USE_THIRDS) {
        const region = getScreenRegion(sy);
        const dir = dx > 0 ? 'right' : 'left';
        const action = regionActionMap[`${dir}-${region}`];
        if (action) calendar.fireAction(action);
      } else {
        calendar.fireAction(dx > 0 ? 'nav.previous' : 'nav.next');
      }
    });
  }

  enableSwipe(document.getElementById('calendar-container'));
```

### Virtual keyboard handling

```javascript
  document.addEventListener('focusin', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
      setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
    }
  });
```

### Pull-down to open command palette

Inspired by Obsidian mobile: pulling down at the top of the view opens the command palette. This is more useful than pull-to-refresh (refresh happens automatically via polling + app resume), and gives touch users instant access to the full action registry.

```javascript
  let pullStart = null;
  const mainContainer = document.getElementById('calendar-container');
  const PULL_THRESHOLD = 80;

  mainContainer.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (mainContainer.scrollTop <= 0) {
      pullStart = { y: e.clientY, t: Date.now() };
    }
  });

  mainContainer.addEventListener('pointerup', (e) => {
    if (!pullStart || e.pointerType !== 'touch') return;
    const dy = e.clientY - pullStart.y;
    pullStart = null;
    if (dy > PULL_THRESHOLD) {
      calendar.fireAction('command-palette.open');
    }
  });
```

The configurable pull-down action is stored as a setting (`pull_down_action`, default `'command-palette.open'`) so users can remap it to any action (e.g. `'data.refresh'` for manual Syncthing refresh if they prefer).

### Settings registration

```javascript
  calendar.registerSettings('Touch Input', [
    { key: 'long_press_delay_ms', label: 'Long-press delay', type: 'number',
      min: 200, max: 1500, default: 500, suffix: 'ms' },
    { key: 'long_press_move_tolerance_px', label: 'Long-press move tolerance', type: 'number',
      min: 5, max: 30, default: 10, suffix: 'px' },
    { key: 'swipe_threshold_px', label: 'Swipe distance threshold', type: 'number',
      min: 20, max: 150, default: 50, suffix: 'px' },
    { key: 'swipe_max_time_ms', label: 'Swipe max time', type: 'number',
      min: 200, max: 1000, default: 500, suffix: 'ms' },
    { key: 'screen_third_gestures_enabled', label: 'Screen-third swipe regions', type: 'checkbox',
      default: true },
    { key: 'pull_down_action', label: 'Pull-down action', type: 'text',
      default: 'command-palette.open', placeholder: 'action ID' },
    { key: 'touch_input_force_enable', label: 'Enable touch gestures on desktop', type: 'checkbox',
      default: false },
  ]);
} // end activate
```

### Gesture cheat-sheet

Accessible from the bottom bar "More" menu (command palette). Register an action:

```javascript
calendar.registerAction('touch.gesture-help', {
  name: 'Gesture cheat-sheet',
  category: 'Help',
  zone: ['global'],
  defaults: [],
  handler: () => showGestureHelp(calendar),
});

function showGestureHelp(calendar) {
  // Simple modal with gesture descriptions
  // Long-press = context menu
  // Swipe left/right = navigate (top=day, mid=week, bottom=month)
  // Pull down at top = command palette
  // Tap = select/open
  // Drag = move/resize
  // Action toolbar = customizable quick actions
}
```

---

## Step 5: Bottom Action Bar

**New extension:** `frontend/js/extensions/bottom_bar/main.js`

```javascript
export function activate(calendar) {
  if (calendar.getPlatform() !== 'android') return;

  const bar = document.createElement('nav');
  bar.className = 'bottom-bar';

  const actions = [
    { icon: '+',      label: 'New',    fn: () => calendar.fireAction('event.create-now') },
    { icon: 'T',      label: 'Today',  fn: () => calendar.fireAction('nav.today') },
    { icon: 'V',      label: 'Views',  fn: () => calendar.fireAction('view.switcher') },
    { icon: 'S',      label: 'Search', fn: () => calendar.fireAction('search.toggle') },
    { icon: '\u2261', label: 'More',   fn: () => calendar.fireAction('command-palette.open') },
  ];

  for (const a of actions) {
    const btn = document.createElement('button');
    btn.className = 'bottom-bar-btn';
    btn.innerHTML = `<span class="bb-icon">${a.icon}</span>` +
                    `<span class="bb-label">${a.label}</span>`;
    btn.addEventListener('click', a.fn);
    bar.appendChild(btn);
  }

  document.getElementById('app').appendChild(bar);
  document.documentElement.style.setProperty('--bottom-bar-height', '56px');
}
```

All buttons delegate to existing registered actions. Zero coupling to extension internals.

---

## Step 6: Action Toolbar

**Inspired by Obsidian mobile.** A horizontally scrollable strip of action buttons that sits above the bottom bar. The user picks which actions appear and in what order -- like a custom keyboard for calendar actions.

### How it works

The toolbar is a floating DOM element. Each button calls `calendar.fireAction(actionId)`. The list of action IDs and their order is stored in a setting (`action_toolbar_items`). Users configure it via a settings UI that lists all registered actions with toggles and up/down reorder buttons.

**New extension:** `frontend/js/extensions/action_toolbar/main.js` (depends on `bottom_bar`)

```javascript
export function activate(calendar) {
  if (calendar.getPlatform() !== 'android' &&
      !calendar.getSettings('touch_input_force_enable')) return;

  const DEFAULT_ITEMS = [
    'undo', 'redo',
    'event.create-now', 'event.delete',
    'event.toggle-break', 'event.toggle-all-day',
    'nav.today', 'nav.previous', 'nav.next',
    'quick-edit.move-down', 'quick-edit.move-up',
    'search.toggle',
  ];

  function getToolbarItems() {
    return calendar.getExtensionSetting('toolbar_items') ?? DEFAULT_ITEMS;
  }

  // ── Build the toolbar DOM ──────────────────────────────────────────────

  const toolbar = document.createElement('div');
  toolbar.className = 'action-toolbar';

  function render() {
    toolbar.innerHTML = '';
    const items = getToolbarItems();
    const allActions = calendar.getActions();

    // Flatten all actions into a lookup map
    const actionMap = new Map();
    for (const [, actions] of allActions) {
      for (const a of actions) actionMap.set(a.id, a);
    }

    for (const id of items) {
      const action = actionMap.get(id);
      if (!action) continue;

      const btn = document.createElement('button');
      btn.className = 'action-toolbar-btn';
      btn.title = action.name;
      // Short label: first word or abbreviation
      btn.textContent = abbreviate(action.name);
      btn.addEventListener('click', () => calendar.fireAction(id));
      toolbar.appendChild(btn);
    }
  }

  function abbreviate(name) {
    // "Select next event" -> "Next"
    // "Toggle break" -> "Break"
    // "Undo" -> "Undo"
    const words = name.replace(/^(Select|Toggle|Open|Goto)\s+/i, '').split(/\s+/);
    return words[0].slice(0, 6);
  }

  // ── Position: above bottom bar, scrollable ─────────────────────────────

  const app = document.getElementById('app');
  const bottomBar = document.querySelector('.bottom-bar');
  if (bottomBar) {
    app.insertBefore(toolbar, bottomBar);
  } else {
    app.appendChild(toolbar);
  }

  render();

  // Re-render if settings change
  calendar.subscribe('settings', render);

  // ── Settings: configure toolbar items ──────────────────────────────────

  calendar.registerAction('toolbar.configure', {
    name: 'Configure action toolbar',
    category: 'Mobile',
    zone: ['global'],
    defaults: [],
    handler: () => showToolbarConfig(calendar, getToolbarItems, render),
  });
}
```

### Toolbar configuration dialog

The config dialog lists all registered actions. Each has a toggle (in toolbar or not) and up/down arrows for ordering. Same pattern as Obsidian's "Manage toolbar options".

```javascript
function showToolbarConfig(calendar, getToolbarItems, onSave) {
  const currentItems = new Set(getToolbarItems());
  const ordered = [...getToolbarItems()];

  // Get all available actions
  const allActions = calendar.getActions();
  const actionMap = new Map();
  for (const [, actions] of allActions) {
    for (const a of actions) actionMap.set(a.id, a);
  }

  // Build the modal with:
  // 1. Enabled actions (in order) -- each with toggle ON + up/down arrows
  // 2. Disabled actions (alphabetical) -- each with toggle OFF
  //
  // Toggle adds/removes from ordered list.
  // Up/down reorders within the ordered list.
  // Save writes to extension settings.

  // ... (NavigableList-based modal, searchable via Ctrl+F)

  function save() {
    calendar.setExtensionSetting('toolbar_items', ordered);
    onSave();
  }
}
```

### CSS

```css
.action-toolbar {
  display: flex;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  gap: 2px;
  padding: 4px 8px;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  scrollbar-width: none;  /* hide scrollbar -- swipe to scroll */
}

.action-toolbar::-webkit-scrollbar { display: none; }

.action-toolbar-btn {
  flex-shrink: 0;
  min-width: 44px;
  height: 36px;
  padding: 4px 10px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-bg);
  color: var(--color-text);
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}

.action-toolbar-btn:active {
  background: var(--color-accent);
  color: var(--color-bg);
}
```

### Layout stacking (bottom to top)

```
[ system navigation bar ]
[ bottom bar (56px) -- New, Today, Views, Search, More ]
[ action toolbar (~44px) -- user-configured scrollable strip ]
[ calendar content ]
```

The action toolbar sits between the calendar content and the bottom bar. `--action-toolbar-height: 44px` is added to the layout padding.

### Settings

Toolbar items stored via `calendar.setExtensionSetting('toolbar_items', [...])` -- persisted in the extension's namespace within `settings.json`. The config dialog is accessible from the command palette ("Configure action toolbar") and from the Settings dialog's Extensions tab.

---

## Step 7: Mobile UI (CSS + Config)

*Previously Step 6.*

### Full-screen dialogs

```css
[data-platform="android"] .modal {
  width: 100vw; height: 100vh; max-width: 100vw;
  border-radius: 0; padding: 16px;
}
[data-platform="android"] .modal-header { padding-top: env(safe-area-inset-top); }
[data-platform="android"] #main-layout { padding-bottom: var(--bottom-bar-height, 0px); }

.bottom-bar {
  position: fixed; bottom: 0; left: 0; right: 0;
  height: var(--bottom-bar-height);
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  display: flex; justify-content: space-around; align-items: center;
  z-index: var(--z-sync-banner);
  padding-bottom: env(safe-area-inset-bottom);
}
```

### Default view: day

Capacitor backend's initial settings seed sets `default_view: 'day'`.

### Viewport meta

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, interactive-widget=resizes-content">
```

### Disable hover tooltips on Android

`detail_tooltip` extension: gate on `enable_hover_tooltips` setting (default: true on desktop, false on Android).

### External keyboard

The keyboard system is entirely DOM-based. External Bluetooth keyboards fire standard `KeyboardEvent`s. **Full shortcut support works out of the box.**

---

## Step 8: Android Back Button

```javascript
CapApp.addListener('backButton', () => {
  // 1. Close context menu
  if (calendar.isContextMenuOpen()) { calendar.closeContextMenu(); return; }
  // 2. Close modal (dispatch Escape -- modals already handle it)
  const overlay = document.getElementById('modal-overlay');
  if (overlay && !overlay.classList.contains('hidden')) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return;
  }
  // 3. Close sidebar
  const sidebar = document.getElementById('calendar-panel');
  if (sidebar?.classList.contains('open')) { sidebar.classList.remove('open'); return; }
  // 4. Deselect event
  if (calendar.getState('selectedEventId')) { calendar.selectEvent(null); return; }
  // 5. Minimize app
  CapApp.minimizeApp();
});
```

---

## Step 9: Syncthing Integration

Data: `Documents/calendorio/data/` syncs with `~/.calendorio/data/` on desktop.
User extensions: `Documents/calendorio/extensions/` syncs with `~/.calendorio/extensions/`.

Code support already built into Step 2:
- Polling (default 30s, configurable) detects Syncthing changes
- `.sync-conflict-*` files filtered in `refreshCache()`
- App resume triggers immediate cache refresh

Additional:
- Manual refresh available via command palette action `data.refresh`
- Sync status indicator in header via `addHeaderWidget`:

```javascript
// In capacitor-backend.js or touch_input extension
let lastSyncChanges = 0;

// After refreshCache detects changes:
if (changed.length > 0) {
  lastSyncChanges = Date.now();
  calendar.showToast(`Synced: ${changed.length} file(s) updated`);
}
```

---

## Step 10: Settings Pass

All settings in the 6 canonical locations (consts.js INITIAL_DATA, settings dialog, guidelines_C.md, technical_user_intro.md, new_user_intro.md, extensions_API.md):

| Setting | Default | Type |
|---------|---------|------|
| `long_press_delay_ms` | 500 | number (200-1500) |
| `long_press_move_tolerance_px` | 10 | number (5-30) |
| `swipe_threshold_px` | 50 | number (20-150) |
| `swipe_max_time_ms` | 500 | number (200-1000) |
| `screen_third_gestures_enabled` | true | checkbox |
| `pull_down_action` | `command-palette.open` | text (action ID) |
| `touch_input_force_enable` | false | checkbox |
| `action_toolbar_items` | (see defaults in Step 6) | ordered action ID list (ext setting) |
| `android_poll_interval_ms` | 30000 | number (5000-300000) |
| `android_refresh_on_resume` | true | checkbox |
| `enable_hover_tooltips` | true (false on Android) | checkbox |
| `drag_threshold_px` | 10 on Android (4 desktop) | number |

---

## Step 11: Documentation Sync

Update the 3 canonical design docs per the docs__sync memory:

- `design/extensions_API.md` -- new `getPlatform()` return value `'android'`, user extension Blob URL loading, new bus events if any
- `design/technical_user_intro.md` -- Android setup, build workflow, data directory, extension path, settings table
- `design/new_user_intro.md` -- mention Android support, Syncthing setup, gesture overview, action toolbar customization

---

## Changes to Existing Files

| File | Change | Risk |
|------|--------|------|
| `frontend/index.html` | 1 script tag + viewport meta | Zero -- guards prevent desktop effect |
| `frontend/js/app.js:201` | 1 line: `if (window.__capacitorReady) await window.__capacitorReady;` | Zero -- `await undefined` is no-op |
| `frontend/css/main.css` | 1 import: `@import url('./android.css');` | Zero -- all rules scoped to `[data-platform="android"]` |
| `frontend/js/extensions/meta_base/config.json` | Add `touch_input`, `bottom_bar`, `action_toolbar` to dependencies | Zero -- extensions detect platform and no-op |
| `package.json` | Capacitor devDependencies + scripts | Zero -- devDependencies don't affect runtime |

**~10-15 lines changed in existing files. Everything else is new files.**

## New Files

| File | Purpose |
|------|---------|
| `frontend/js/capacitor-backend.js` | storageBackend (cache + Capacitor FS + user ext discovery) |
| `frontend/css/android.css` | Touch targets, bottom bar, full-screen dialogs |
| `frontend/js/extensions/touch_input/{main.js,config.json}` | Long-press, swipe, screen-thirds, pull-to-command-palette, gesture help |
| `frontend/js/extensions/bottom_bar/{main.js,config.json,style.css}` | Mobile bottom navigation |
| `frontend/js/extensions/action_toolbar/{main.js,config.json,style.css}` | Configurable scrollable action strip (Obsidian-style) |
| `capacitor/capacitor.config.ts` | Capacitor project config |
| `capacitor/build-extensions.js` | Build-time extension manifest generator |
| `android/.../UserExtPathHandler.kt` | Native handler: serves user extensions at `/user-ext/*` URLs |
| `android/` | Generated Capacitor Android project |

---

## Time Estimate (Implementation + Debugging)

| Step | Work | Impl | Debug/Test | Total |
|------|------|------|------------|-------|
| 1 | Capacitor scaffolding + Arch SDK setup | 0.5d | 0.5-1d (gradle, SDK versions, ADB) | 1-1.5d |
| 2 | Storage backend + user extensions | 2d | 1-2d (cache edge cases, shouldInterceptRequest, first-boot) | 3-4d |
| 3 | Touch targets CSS | 0.25d | 0.25d (check on real device) | 0.5d |
| 4 | Touch input extension (all of it) | 1.5d | 1-1.5d (threshold tuning on glass, screen-thirds feel) | 2.5-3d |
| 5 | Bottom bar | 0.5d | 0.5d (spacing, safe areas) | 1d |
| 6 | Action toolbar + config dialog | 1.5d | 1d (scrolling, reorder UI, action discovery) | 2.5d |
| 7 | Mobile UI | 1d | 1d (virtual keyboard, rotation, dialogs) | 2d |
| 8 | Back button | 0.25d | 0.25d | 0.5d |
| 9 | Syncthing | 0.5d | 0.5d (end-to-end sync test) | 1d |
| 10 | Settings pass | 0.5d | 0.25d | 0.75d |
| 11 | Docs | 0.5d | -- | 0.5d |
| -- | **Total** | **~9d** | **~6.5-8d** | **~15.5-18.5d** |

**Honest range: 15-19 working days.** Could be 13 if Capacitor is smooth; could be 21 if WebView has quirks or the toolbar config UI needs multiple iterations.

The biggest unknowns (where debugging time hides):
- **Step 1**: Arch + Android SDK + Gradle -- first-time setup friction
- **Step 2**: Cache correctness, `shouldInterceptRequest` for user extensions, `getExtensionUrls` being async (the existing interface is sync -- need to verify the loader handles a Promise)
- **Step 4**: Touch thresholds feel different on every device. Screen-thirds may need multiple iterations.
- **Step 6**: The toolbar config dialog (reorderable action list) is a new UI pattern. The list itself is simple, but making it feel right with all ~60+ registered actions needs work.

---

## Risks and Mitigations

1. **ES modules in WebView**: Android 7+ (Chrome 61+). Set `minSdkVersion 24`.
2. **Relative URL import()**: Capacitor serves `frontend/` as web root. Relative paths resolve correctly for built-in extensions. User extensions served via native `shouldInterceptRequest` at `/user-ext/*` -- relative imports resolve naturally.
3. **Cache before first read**: `__capacitorReady` awaited before any storage access.
4. **Non-atomic writes**: Fine for single-device. Syncthing conflict files filtered.
5. **Memory**: Cache < 500KB typically. Negligible.
6. **getExtensionUrls is async on Android**: The existing loader in `core/extensions.js` calls `window.storageBackend.getExtensionUrls()` -- need to verify it handles/awaits a Promise. If not, small change to make it await.
7. **Screen-third discoverability**: Gesture cheat-sheet accessible from command palette + bottom bar "More".
8. **User extension multi-file imports**: Solved via native `shouldInterceptRequest` handler serving `/user-ext/*` from Documents. Relative imports resolve naturally. ~30 lines of Kotlin, one-time setup.

---

## Verification Checklist

1. Build APK: `npm run android:sync && npm run android:build`
2. Install: `adb install ...debug.apk`
3. App launches, create/edit/delete events, data persists across restart
4. All 28 built-in extensions load (`chrome://inspect`)
5. User extension (multi-file, with relative imports) created on desktop syncs to phone and loads
6. Long-press opens context menu on events, time slots, day headers
7. Haptic feedback on long-press
8. Swipe left/right navigates (day in top third, week in middle, month in bottom)
9. Pull-down at top opens command palette
10. Bottom bar: New, Today, Views, Search, More all work
11. Action toolbar: scrollable, buttons fire correct actions
12. Action toolbar: config dialog -- toggle actions on/off, reorder, saves correctly
13. Back button chain: close menu -> modal -> sidebar -> deselect -> minimize
14. External Bluetooth keyboard shortcuts work
15. Syncthing sync: create event on desktop, appears on phone
16. Notifications fire for reminders
17. Landscape rotation works
18. Gesture cheat-sheet accessible from command palette
19. All settings appear in Settings dialog on Android
20. Settings synced from desktop apply on Android
