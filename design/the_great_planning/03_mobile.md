# Phase 3 — Mobile

**Read `base.md` first.** These features bring Calendorio to Android. They can be done in parallel with Phase 2 or after it.

---

## 3.1 Android App

### Summary

Wrap Calendorio in a native Android shell using Capacitor (or similar WebView framework). The calendar runs as a web app inside a WebView with native access to file system and notifications.

### Type: New platform

### Design

- **Framework**: Capacitor (preferred — good Electron-to-mobile story, maintained by Ionic team)
  - Alternative: plain WebView with a JavaScript bridge (more control, more work)
- **Platform backend**: New file implementing the `window.storageBackend` interface for Android
  - File I/O via Capacitor Filesystem plugin (scoped storage on Android 11+)
  - Notifications via Capacitor Local Notifications plugin
  - Platform detection returns `'android'`
- **Touch adaptations**:
  - Click-and-hold (long press) for context menu (instead of right-click)
  - Touch-drag for event movement (with sufficient threshold to distinguish from scroll)
  - Larger touch targets for event edges (resize)
  - Swipe for day/week navigation (optional, could conflict with scroll)
- **Data location**: App-scoped storage. For sync (Syncthing/Dropbox), the data directory should be in a Syncthing-accessible location if possible.

### Challenges

- **Scoped storage** (Android 11+): Apps can't freely access external storage. Need to either:
  - Store in app-private directory (works for the app, but Syncthing can't see it)
  - Use SAF (Storage Access Framework) for a user-chosen directory (complex but enables sync)
  - Decision: support both — default to app-private, setting to choose SAF directory
- **Performance**: Month view with many events might be slow in WebView. Profile and optimize.
- **Keyboard**: Android soft keyboard interacts differently with our keyboard shortcut system. Soft keyboard events shouldn't trigger action handlers.

### Architecture Guidance

- The platform abstraction (`window.storageBackend`) already exists — Android just needs its own implementation
- Most of the app will work unchanged. The main work is: building the Capacitor project, writing the storage backend, and adding touch event handling alongside mouse events.
- Consider: should touch events be handled in core (alongside mouse), or in a separate extension? Since drag.js (extension) handles mouse drag, a parallel `touch_drag.js` extension could handle touch.

### Starting Points

- `preload.js` (the interface to replicate on Android)
- The drag extension (mouse event handling that needs touch equivalents)
- The context menu system (needs long-press trigger)
- Capacitor documentation for Filesystem and Local Notifications plugins

### Verification

- App opens on Android device/emulator
- Create event (tap empty space), edit it, delete it
- Long-press event → context menu appears
- Drag event to new time → event moves
- Notification fires at reminder time
- Data persists across app close/reopen
- (If SAF mode): data visible to Syncthing

---

## 3.2 Floating Keyboard

### Summary

A floating bar of action buttons at the bottom of the screen (like Obsidian mobile's toolbar). Exposes keyboard shortcuts as tappable buttons — bringing the power-user keyboard experience to touch devices.

### Type: Extension (works in Electron too, for testing)

### Design

- **Visual**: Horizontal bar, fixed at bottom of screen. Scrollable horizontally if more buttons than screen width.
- **Buttons**: Each button maps to one registered action. Displays either:
  - A single character/letter (e.g., "d" for day view)
  - An emoji (e.g., "🗑" for delete)
  - A short label (e.g., "Undo")
- **Customization** (stored in `mobile_keyboard.json`):
  - Which actions to show (list of action IDs)
  - Order of buttons
  - Label for each button (character, emoji, or short text)
  - Whether the bar is visible (toggle)
- **Default buttons** (sensible starting set):
  - Undo, Redo, Delete, Space (create), Enter (edit), Escape, ↑, ↓, ←, →
  - View switches: d, 3, w, m
  - Toggles: All-day, Break
- **Interaction**:
  - Tap button → fires the associated action handler
  - Long-press button → shows tooltip with full action name
  - Swipe horizontally to scroll through buttons
  - Drag to reorder (in an edit mode, not during normal use)

### Architecture Guidance

- This is a pure extension. It uses `calendar.getActions()` to enumerate available actions and fires them directly.
- The configuration (which buttons, what order, what labels) is extension-specific data stored via `readDataFile`/`writeDataFile`.
- It should register a "toggle floating keyboard" action so users can show/hide it.
- Consider: should it appear in Electron too? Yes — useful for testing, and some users might prefer it even on desktop (e.g., tablet mode on a 2-in-1 laptop).

### Keyboard Actions

| Action ID | Name | Default | Category |
|-----------|------|---------|----------|
| `mobile-kb.toggle` | Toggle floating keyboard | (none) | UI |
| `mobile-kb.edit` | Edit keyboard layout | (none) | UI |

### Starting Points

- The extension API for `registerAction` and `getActions()` (to enumerate available actions)
- How header widgets and sidebar panels are rendered (for patterns on injecting UI)
- `readDataFile`/`writeDataFile` (for loading/saving keyboard configuration)

### Verification

- Enable floating keyboard → bar appears at bottom
- Tap "d" button → switches to day view
- Tap "Undo" button → undoes last action
- Scroll horizontally → more buttons accessible
- Toggle off → bar disappears
- Configuration persists across restarts
- Works in both Electron and Android WebView
