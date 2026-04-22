/**
 * HTTP storage backend for browser mode.
 *
 * When running in Electron, preload.js sets window.storageBackend via
 * contextBridge before any renderer scripts execute — this module detects
 * that and becomes a no-op.
 *
 * When running in a browser (served by server.js), this module provides
 * the same window.storageBackend interface using fetch/XHR to the local
 * HTTP server.
 *
 * Key design decision: readFile() and getExtensionUrls() use synchronous
 * XMLHttpRequest because the existing storage layer (loaders.js) calls them
 * synchronously. Sync XHR to localhost is fast (~1ms) and avoids rewriting
 * the entire storage pipeline.
 */

if (!window.storageBackend) {
  // ── Helpers ──────────────────────────────────────────────────────────────

  /** Synchronous GET returning the response text, or null on 404. */
  function syncGet(url) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.send();
    if (xhr.status === 404) return null;
    if (xhr.status !== 200) {
      throw new Error(`HTTP ${xhr.status} for GET ${url}`);
    }
    return xhr.responseText;
  }

  /** Synchronous GET returning parsed JSON. */
  function syncGetJSON(url) {
    const text = syncGet(url);
    return text !== null ? JSON.parse(text) : null;
  }

  // ── SSE file-change watcher ──────────────────────────────────────────────

  let eventSource = null;
  const changeCallbacks = [];

  function startSSE() {
    if (eventSource) return;
    eventSource = new EventSource('/api/events');
    eventSource.onmessage = (e) => {
      try {
        const { file } = JSON.parse(e.data);
        for (const cb of changeCallbacks) cb(file);
      } catch { /* ignore malformed events */ }
    };
    eventSource.onerror = () => {
      // SSE will auto-reconnect; no action needed
    };
  }

  // ── Browser notifications ────────────────────────────────────────────────

  let notificationPermission = Notification?.permission ?? 'denied';

  function browserNotify(title, body) {
    if (!('Notification' in window)) return;
    if (notificationPermission === 'granted') {
      new Notification(title, { body });
    } else if (notificationPermission !== 'denied') {
      Notification.requestPermission().then((perm) => {
        notificationPermission = perm;
        if (perm === 'granted') new Notification(title, { body });
      });
    }
  }

  // ── The backend ──────────────────────────────────────────────────────────

  window.storageBackend = {
    // Platform info
    getPlatform: () => 'browser',

    // Data directory (informational only in browser mode)
    getDataDir: () => syncGet('/api/data-dir') ?? '',

    // Config
    getConfig: () => syncGetJSON('/api/config') ?? {},
    saveConfig: (newConfig) => {
      fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      }).catch(() => { /* best effort */ });
    },

    getDefaultTimezone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,

    // File I/O
    readFile: (relativePath) => syncGet(`/api/file?path=${encodeURIComponent(relativePath)}`),

    writeFileAtomic: async (relativePath, data) => {
      const res = await fetch(`/api/file?path=${encodeURIComponent(relativePath)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'text/plain' },
        body: data,
      });
      if (!res.ok) throw new Error(`writeFileAtomic failed: ${res.status}`);
    },

    // File watching via SSE
    startWatching: () => startSSE(),
    onFileChanged: (cb) => changeCallbacks.push(cb),
    removeFileChangedListener: (cb) => {
      const idx = changeCallbacks.indexOf(cb);
      if (idx !== -1) changeCallbacks.splice(idx, 1);
    },

    // Extension loading
    getExtensionUrls: () => syncGetJSON('/api/extensions') ?? [],

    // Notifications (browser Notification API)
    notify: (title, body) => browserNotify(title, body),

    // Logging (fire-and-forget)
    appendLog: (line) => {
      try {
        navigator.sendBeacon('/api/log', line);
      } catch {
        // Fallback to fetch if sendBeacon unavailable
        fetch('/api/log', { method: 'POST', body: line }).catch(() => {});
      }
    },
  };
}
