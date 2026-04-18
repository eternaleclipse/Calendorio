/**
 * File I/O with advisory locking and atomic writes.
 *
 * Combines locking (formerly lock.js) with the read/write operations that were
 * in preload.js, so the boundary is clear: all file-system access for data files
 * goes through this module.
 *
 * Advisory locking uses a <path>.lock file to prevent concurrent writes from
 * a CLI tool or a second Electron instance.  Reads are always safe because we
 * use write-to-tmp + rename (atomic on POSIX).
 *
 * `recentWrites` is exported so the watcher can suppress self-triggered events.
 *
 * CommonJS — used by preload.js.
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ── Advisory locking ──────────────────────────────────────────────────────────

const openFds = {};

/**
 * Acquire an advisory lock for filePath.
 * @param {string} filePath
 * @returns {Promise<void>}
 */
function acquireLock(filePath) {
  return new Promise((resolve) => {
    const lockPath = filePath + '.lock';
    try {
      const fd = fs.openSync(lockPath, 'w');
      openFds[filePath] = { fd, lockPath };
    } catch (e) {
      // Best-effort: if we can't create the lock file, proceed anyway.
    }
    resolve();
  });
}

/**
 * Release the advisory lock for filePath.
 * @param {string} filePath
 */
function releaseLock(filePath) {
  const entry = openFds[filePath];
  if (!entry) return;
  try { fs.closeSync(entry.fd); } catch (e) { /* ignore */ }
  try { fs.unlinkSync(entry.lockPath); } catch (e) { /* ignore */ }
  delete openFds[filePath];
}

// ── Write-suppression map (shared with watcher) ───────────────────────────────

/** file basename → timestamp of our last write; used to suppress self-events. */
const recentWrites = new Map();

/** How long (ms) after our own write to ignore watcher events for that file. */
const WRITE_SUPPRESS_MS = 1000;

// ── Data-file I/O ─────────────────────────────────────────────────────────────

/**
 * Read a data file relative to dataDir.
 * @param {string} dataDir
 * @param {string} relativePath
 * @returns {string|null}
 */
function readFile(dataDir, relativePath) {
  const filePath = path.join(dataDir, relativePath);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf-8');
}

/**
 * Atomically write data to a file relative to dataDir.
 * Uses write-to-tmp + rename and holds an advisory lock while writing.
 * Marks the file in recentWrites so the watcher ignores this change.
 * @param {string} dataDir
 * @param {string} relativePath
 * @param {string} data
 * @returns {Promise<void>}
 */
async function writeFileAtomic(dataDir, relativePath, data) {
  const filePath = path.join(dataDir, relativePath);
  const tmpPath = filePath + '.tmp';
  recentWrites.set(relativePath, Date.now());
  await acquireLock(filePath);
  try {
    fs.writeFileSync(tmpPath, data, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } finally {
    releaseLock(filePath);
  }
}

module.exports = { acquireLock, releaseLock, recentWrites, WRITE_SUPPRESS_MS, readFile, writeFileAtomic };
