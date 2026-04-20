/**
 * Extension URL resolution.
 *
 * Reads extensions.json and resolves each entry to a file:// URL that the
 * renderer can dynamically import.
 *
 * Built-in extensions are auto-discovered from frontend/js/extensions/ and
 * always loaded (even if missing from extensions.json). Load order is
 * determined by EXTENSION_LOAD_ORDER in consts.js — unknown extensions
 * get default priority and load last.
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
import { EXTENSION_LOAD_ORDER, EXTENSION_DEFAULT_PRIORITY } from './consts.js';

/**
 * Discover all built-in extension names by scanning the extensions directory.
 * Returns bare names (without .js suffix).
 */
function discoverBuiltInExtensions(appDir) {
  const extDir = path.join(appDir, 'frontend', 'js', 'extensions');
  try {
    return fs.readdirSync(extDir)
      .filter(f => f.endsWith('.js'))
      .map(f => f.replace(/\.js$/, ''));
  } catch {
    return [];
  }
}

/**
 * Sort extension names by EXTENSION_LOAD_ORDER priority.
 * Unknown extensions get EXTENSION_DEFAULT_PRIORITY and sort alphabetically among themselves.
 */
function sortByLoadOrder(names) {
  return [...names].sort((a, b) => {
    const pa = EXTENSION_LOAD_ORDER[a] ?? EXTENSION_DEFAULT_PRIORITY;
    const pb = EXTENSION_LOAD_ORDER[b] ?? EXTENSION_DEFAULT_PRIORITY;
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b);
  });
}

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

  // Auto-discover built-in extensions from the extensions directory.
  const discovered = discoverBuiltInExtensions(appDir);

  // Merge: all discovered built-ins + any user-added entries from extensions.json
  const isUserEntry = e => e.startsWith('./') || e.startsWith('../') || path.isAbsolute(e);
  const userExtras = entries.filter(isUserEntry);
  const allBuiltIn = new Set([...discovered, ...entries.filter(e => !isUserEntry(e))]);

  // Sort built-ins by load order, then append user extras
  const sorted = sortByLoadOrder([...allBuiltIn]);
  const final = [...sorted, ...userExtras];

  return final.map((entry) => {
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
