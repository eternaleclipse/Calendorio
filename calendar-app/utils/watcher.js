/**
 * File-system watcher for the data directory.
 *
 * Watches the entire data directory (and deleted/ subdirectory) for external
 * changes — e.g. files updated by Syncthing.  All JSON files are watched
 * automatically; there is no static allowlist.
 *
 * Self-triggered events (from our own writeFileAtomic) are suppressed via
 * the shared recentWrites map from file-ops.js.
 *
 * CommonJS — used by preload.js.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { recentWrites, WRITE_SUPPRESS_MS } = require('./file-ops');

let watchers = {};
let changeCallbacks = [];

/**
 * Start watching all JSON files in dataDir (and deleted/ subdirectory).
 * Safe to call multiple times; already-watched directories are skipped.
 * @param {string} dataDir
 */
function startWatching(dataDir) {
  _watchDir(dataDir, dataDir);
  const deletedDir = path.join(dataDir, 'deleted');
  if (fs.existsSync(deletedDir)) _watchDir(deletedDir, dataDir);
}

/**
 * Stop all active watchers and clear callbacks.
 */
function stopWatching() {
  for (const watcher of Object.values(watchers)) {
    try { watcher.close(); } catch (e) { /* ignore */ }
  }
  watchers = {};
  changeCallbacks = [];
}

/**
 * Register a callback invoked with the relative file path when an external
 * change is detected.
 * @param {function(string): void} callback
 */
function onFileChanged(callback) {
  changeCallbacks.push(callback);
}

/**
 * Remove a previously registered change callback.
 * @param {function} callback
 */
function removeFileChangedListener(callback) {
  changeCallbacks = changeCallbacks.filter(cb => cb !== callback);
}

// ── Internal ──────────────────────────────────────────────────────────────────

function _watchDir(dirPath, dataDir) {
  if (watchers[dirPath]) return;
  try {
    watchers[dirPath] = fs.watch(dirPath, (_eventType, filename) => {
      if (!filename || !filename.endsWith('.json')) return;
      // Build relative path using forward slashes (matches writeFileAtomic keys)
      const rel = path.join(path.relative(dataDir, dirPath), filename).replace(/\\/g, '/');
      const lastWrite = recentWrites.get(rel);
      if (lastWrite && Date.now() - lastWrite < WRITE_SUPPRESS_MS) return;
      for (const cb of changeCallbacks) cb(rel);
    });
  } catch (e) {
    // Watch not supported or directory issue — skip silently.
  }
}

module.exports = { startWatching, stopWatching, onFileChanged, removeFileChangedListener };
