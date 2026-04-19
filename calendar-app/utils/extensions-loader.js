/**
 * Extension URL resolution.
 *
 * Reads extensions.json and resolves each entry to a file:// URL that the
 * renderer can dynamically import.
 *
 * Entry formats:
 *   "name"         → built-in: <appDir>/frontend/js/extensions/<name>.js
 *   "./rel.js"     → user extension relative to dataDir
 *   "/abs/path.js" → absolute path
 *
 * ES module.
 */

import fs from 'fs';
import path from 'path';
import { BUILT_IN_EXTENSIONS } from './consts.js';

/**
 * @param {string} dataDir
 * @param {string} appDir  — directory of the app root (where main.js lives)
 * @returns {Array<{entry: string, url: string}>}
 */
export function getExtensionUrls(dataDir, appDir) {
  let entries = [];
  const extPath = path.join(dataDir, 'extensions.json');
  try {
    const raw = fs.readFileSync(extPath, 'utf-8');
    const parsed = JSON.parse(raw);
    entries = parsed.extensions ?? [];
  } catch (e) {
    console.warn('Could not read extensions.json:', e.message);
  }

  // Built-in extensions always load in their defined order.
  // User-added (non-built-in) extensions are appended after.
  const userExtras = entries.filter(e => !BUILT_IN_EXTENSIONS.includes(e));
  entries = [...BUILT_IN_EXTENSIONS, ...userExtras];

  return entries.map((entry) => {
    let absPath;
    if (entry.startsWith('./') || entry.startsWith('../')) {
      absPath = path.resolve(dataDir, entry);
    } else if (path.isAbsolute(entry)) {
      absPath = entry;
    } else {
      absPath = path.join(appDir, 'frontend', 'js', 'extensions', entry + '.js');
    }
    const url = 'file://' + absPath.replace(/\\/g, '/');
    return { entry, url };
  });
}
