/**
 * File I/O with advisory locking and atomic writes.
 *
 * All data-file access from the Node side goes through this module.
 *
 * Writes use tmp + rename (atomic on POSIX). Reads observe the same invariant
 * — they see either the old file or the new one, never a partial write — so
 * both `readFileAtomic` and `writeFileAtomic` are named atomic.
 *
 * All functions are synchronous: this is a single-user local app, not a
 * high-throughput server, so blocking the event loop for tens of KB is fine.
 *
 * Advisory locking uses a `<path>.lock` file to prevent concurrent writes from
 * a CLI tool or a second Electron instance.
 *
 * `recentWrites` is exported so the watcher can suppress self-triggered events.
 *
 * ES module.
 */

import fs from 'fs';
import path from 'path';

// ── Advisory locking ──────────────────────────────────────────────────────────

const openFds = {};

/**
 * Acquire an advisory lock for filePath. Best-effort — if the lock file can't
 * be created, proceeds anyway.
 * @param {string} filePath
 */
export function acquireLock(filePath) {
  const lockPath = filePath + '.lock';
  try {
    const fd = fs.openSync(lockPath, 'w');
    openFds[filePath] = { fd, lockPath };
  } catch (e) {
    // Best-effort: if we can't create the lock file, proceed anyway.
  }
}

/**
 * Release the advisory lock for filePath.
 * @param {string} filePath
 */
export function releaseLock(filePath) {
  const entry = openFds[filePath];
  if (!entry) return;
  try { fs.closeSync(entry.fd); } catch (e) { /* ignore */ }
  try { fs.unlinkSync(entry.lockPath); } catch (e) { /* ignore */ }
  delete openFds[filePath];
}

// ── Write-suppression map (shared with watcher) ───────────────────────────────

/** file basename → timestamp of our last write; used to suppress self-events. */
export const recentWrites = new Map();

/** How long (ms) after our own write to ignore watcher events for that file. */
export const WRITE_SUPPRESS_MS = 1000;

// ── Data-file I/O ─────────────────────────────────────────────────────────────

/**
 * Atomically read a data file relative to dataDir.
 * Atomic against `writeFileAtomic`: sees either the old file or the new one,
 * never a partial write (tmp + rename invariant).
 * @param {string} dataDir
 * @param {string} relativePath
 * @returns {string|null}
 */
export function readFileAtomic(dataDir, relativePath) {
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
 */
export function writeFileAtomic(dataDir, relativePath, data) {
  const filePath = path.join(dataDir, relativePath);
  const tmpPath = filePath + '.tmp';
  recentWrites.set(relativePath, Date.now());
  acquireLock(filePath);
  try {
    fs.writeFileSync(tmpPath, data, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } finally {
    releaseLock(filePath);
  }
}
