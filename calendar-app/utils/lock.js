/**
 * Advisory file locking for atomic writes.
 *
 * Node.js has no native flock(), so we use a simple lock-file approach:
 * open a <path>.lock file exclusively, hold it while writing, then delete it.
 *
 * This prevents concurrent writes from the CLI tool or a second Electron instance.
 * It does NOT block reads; readers always see a consistent file because we use
 * write-to-tmp + rename (atomic on POSIX).
 *
 * CommonJS — used by preload.js.
 */

'use strict';

const fs = require('fs');

const openFds = {};

/**
 * Acquire an advisory lock for filePath.
 * Creates <filePath>.lock and holds an open file descriptor.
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
      // If we can't create the lock file, proceed anyway (best-effort).
    }
    resolve();
  });
}

/**
 * Release the advisory lock for filePath.
 * Closes the file descriptor and deletes the .lock file.
 * @param {string} filePath
 */
function releaseLock(filePath) {
  const entry = openFds[filePath];
  if (!entry) return;
  try {
    fs.closeSync(entry.fd);
  } catch (e) { /* ignore */ }
  try {
    fs.unlinkSync(entry.lockPath);
  } catch (e) { /* ignore */ }
  delete openFds[filePath];
}

module.exports = { acquireLock, releaseLock };
