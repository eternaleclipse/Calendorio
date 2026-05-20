/**
 * Cordova storage backend for Android.
 *
 * Implements window.storageBackend backed by cordova-plugin-file with an
 * in-memory cache. The cache is necessary because readFile() is synchronous
 * everywhere in the codebase, but cordova-plugin-file's APIs are async.
 *
 * Bootstrap flow:
 *   1. This module runs synchronously, setting window.storageBackend with
 *      cache-backed sync reads. The cache starts empty.
 *   2. It also sets window.__cordovaReady — a promise that resolves after
 *      `deviceready` fires AND the cache is populated from disk.
 *   3. app.js awaits __cordovaReady before any storage access.
 *
 * Migration: if localStorage has data from the previous MVP backend (cal:*
 * keys), copy it to disk on first run, then clear localStorage.
 *
 * Extension URLs come from a build-time manifest embedded in index.html.
 */

if (!window.storageBackend && window.cordova) {
  const KNOWN_FILES = [
    'events.json',
    'calendars.json',
    'settings.json',
    'deleted/events.json',
    'deleted/calendars.json',
    'templates.json',
    'keyboard_shortcuts.json',
    'extensions.json',
  ];

  const cache = new Map();        // relativePath -> string|null
  const changeCallbacks = [];
  let dataDirURL = null;          // set on deviceready
  let config = {};

  // ── cordova-plugin-file helpers (callback → Promise wrappers) ─────────────

  function resolveURL(url) {
    return new Promise((resolve, reject) => window.resolveLocalFileSystemURL(url, resolve, reject));
  }

  function getDirEntry(parent, name) {
    return new Promise((resolve, reject) => parent.getDirectory(name, { create: true }, resolve, reject));
  }

  function getFileEntry(parent, name, create) {
    return new Promise((resolve, reject) => parent.getFile(name, { create }, resolve, reject));
  }

  function readEntry(fileEntry) {
    return new Promise((resolve, reject) => {
      fileEntry.file((file) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsText(file);
      }, reject);
    });
  }

  function writeEntry(fileEntry, data) {
    return new Promise((resolve, reject) => {
      fileEntry.createWriter((writer) => {
        writer.onwriteend = () => resolve();
        writer.onerror = reject;
        writer.write(new Blob([data], { type: 'text/plain' }));
      }, reject);
    });
  }

  async function resolveParentDir(relPath) {
    const parts = relPath.split('/');
    const fileName = parts.pop();
    let dir = await resolveURL(dataDirURL);
    for (const part of parts) {
      dir = await getDirEntry(dir, part);
    }
    return { dir, fileName };
  }

  async function readFromDisk(relPath) {
    try {
      const { dir, fileName } = await resolveParentDir(relPath);
      const entry = await getFileEntry(dir, fileName, false);
      return await readEntry(entry);
    } catch {
      return null;  // doesn't exist or unreadable
    }
  }

  async function writeToDisk(relPath, data) {
    const { dir, fileName } = await resolveParentDir(relPath);
    const entry = await getFileEntry(dir, fileName, true);
    await writeEntry(entry, data);
  }

  // ── Cache init ────────────────────────────────────────────────────────────

  async function initCache() {
    // Pick a data directory under externalDataDirectory (no permissions needed,
    // visible to file managers that can access Android/data/com.calendorio.app/).
    const base = window.cordova.file.externalDataDirectory ?? window.cordova.file.dataDirectory;
    dataDirURL = base + 'data/';

    // Ensure the base directory exists
    const baseDir = await resolveURL(base);
    await getDirEntry(baseDir, 'data');

    // Load each known file into the cache (null if missing)
    for (const f of KNOWN_FILES) {
      cache.set(f, await readFromDisk(f));
    }

    // Migrate localStorage data from the MVP backend, if present
    await migrateFromLocalStorage();
  }

  async function migrateFromLocalStorage() {
    const PREFIX = 'cal:';
    const keys = Object.keys(localStorage).filter(k => k.startsWith(PREFIX));
    if (keys.length === 0) return;

    console.log(`[cordova-backend] Migrating ${keys.length} key(s) from localStorage to disk`);
    for (const key of keys) {
      const relPath = key.slice(PREFIX.length);
      const value = localStorage.getItem(key);
      if (relPath === '__config__') {
        try { config = JSON.parse(value); } catch { /* ignore */ }
        continue;
      }
      // Only migrate if the file doesn't already exist on disk
      if (cache.get(relPath) == null && value != null) {
        await writeToDisk(relPath, value);
        cache.set(relPath, value);
      }
    }
    // Clear migrated keys
    for (const key of keys) localStorage.removeItem(key);
  }

  // ── File watching (polling + app resume) ──────────────────────────────────

  let pollTimer = null;

  async function refreshCache() {
    const changed = [];
    for (const f of KNOWN_FILES) {
      if (f.includes('.sync-conflict-')) continue;  // Syncthing conflict markers
      const fresh = await readFromDisk(f);
      if (fresh !== cache.get(f)) {
        cache.set(f, fresh);
        changed.push(f);
      }
    }
    for (const f of changed) {
      for (const cb of changeCallbacks) cb(f);
    }
  }

  function getSetting(key, fallback) {
    try {
      const settings = JSON.parse(cache.get('settings.json') ?? '{}');
      return settings[key] ?? fallback;
    } catch {
      return fallback;
    }
  }

  function startPolling() {
    if (pollTimer) return;
    const intervalMs = getSetting('android_poll_interval_ms', 30000);
    pollTimer = setInterval(refreshCache, intervalMs);
    document.addEventListener('resume', refreshCache, false);  // Cordova app-resume event
  }

  // ── Extension manifest ────────────────────────────────────────────────────

  function loadExtensionManifest() {
    const el = document.getElementById('ext-manifest');
    if (!el) return [];
    try {
      const manifest = JSON.parse(el.textContent);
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

  // ── The backend ───────────────────────────────────────────────────────────

  window.storageBackend = {
    getPlatform: () => 'android',
    getDataDir: () => dataDirURL ?? '',

    getConfig: () => ({ ...config }),
    saveConfig: (newConfig) => {
      Object.assign(config, newConfig);
      // Best-effort persistence — config is not critical (settings are in settings.json)
      writeToDisk('config.json', JSON.stringify(config, null, 2)).catch(() => {});
    },

    // Synchronous read from cache (cache is populated before any read)
    readFile: (relativePath) => cache.get(relativePath) ?? null,

    writeFileAtomic: async (relativePath, data) => {
      cache.set(relativePath, data);
      await writeToDisk(relativePath, data);
    },

    startWatching: () => startPolling(),
    onFileChanged: (cb) => { changeCallbacks.push(cb); },
    removeFileChangedListener: (cb) => {
      const i = changeCallbacks.indexOf(cb);
      if (i !== -1) changeCallbacks.splice(i, 1);
    },

    getExtensionUrls: () => loadExtensionManifest(),

    notify: () => {},  // local notifications added later

    isDebugMode: () => false,

    appendLog: (line) => {
      console.log('[calendorio]', line);
    },
  };

  // ── Cache init runs on deviceready ────────────────────────────────────────

  window.__cordovaReady = new Promise((resolve) => {
    document.addEventListener('deviceready', async () => {
      try {
        await initCache();
        console.log(`[cordova-backend] Cache ready (${cache.size} files from ${dataDirURL})`);
      } catch (e) {
        console.error('[cordova-backend] Cache init failed', e);
      }
      resolve();
    }, false);
  });
}
