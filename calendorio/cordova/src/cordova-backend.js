/**
 * Cordova storage backend for Android.
 *
 * When running in Cordova, this module provides the window.storageBackend
 * interface using localStorage for persistence. This is the simplest
 * backend — synchronous reads, no plugin dependencies.
 *
 * Guard: only activates if storageBackend isn't already set (same pattern
 * as http-backend.js for browser mode).
 *
 * Extension URLs are read from a <script id="ext-manifest"> tag embedded
 * in index.html by the build hook.
 */

if (!window.storageBackend) {
  const PREFIX = 'cal:';
  const CONFIG_KEY = 'cal:__config__';

  // ── Extension manifest ────────────────────────────────────────────────────

  function loadExtensionManifest() {
    const el = document.getElementById('ext-manifest');
    if (!el) return [];
    try {
      const manifest = JSON.parse(el.textContent);
      // Resolve relative paths to absolute URLs against the document base.
      // `import(url)` requires either a full URL or a path starting with ./ or /;
      // bare paths like "js/extensions/foo/main.js" fail as bare specifiers.
      return manifest.map(({ entry, url, cssUrl }) => ({
        entry,
        url: url ? new URL(url, document.baseURI).href : null,
        cssUrl: cssUrl ? new URL(cssUrl, document.baseURI).href : null,
      }));
    } catch (e) {
      console.warn('[cordova-backend] Failed to parse extension manifest', e);
      return [];
    }
  }

  // ── The backend ──────────────────────────────────────────────────────────

  window.storageBackend = {
    // Platform info
    getPlatform: () => 'android',

    // Data directory (informational)
    getDataDir: () => 'localStorage://',

    // Config
    getConfig: () => {
      try {
        return JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
      } catch {
        return {};
      }
    },
    saveConfig: (newConfig) => {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(newConfig));
    },

    // File I/O — localStorage is synchronous, matching the readFile contract
    readFile: (relativePath) => localStorage.getItem(PREFIX + relativePath),

    writeFileAtomic: async (relativePath, data) => {
      localStorage.setItem(PREFIX + relativePath, data);
    },

    // File watching — no external filesystem to watch
    startWatching: () => {},
    onFileChanged: () => {},
    removeFileChangedListener: () => {},

    // Extension loading — from build-time manifest
    getExtensionUrls: () => loadExtensionManifest(),

    // Notifications — no-op for now
    notify: () => {},

    // Debug mode
    isDebugMode: () => false,

    // Logging
    appendLog: (line) => {
      console.log('[calendorio]', line);
    },
  };
}
