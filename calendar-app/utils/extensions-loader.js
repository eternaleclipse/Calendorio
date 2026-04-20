/**
 * Extension URL resolution.
 *
 * Reads extensions.json and resolves each entry to a file:// URL that the
 * renderer can dynamically import.
 *
 * Built-in extensions are auto-discovered from frontend/js/extensions/ and
 * always loaded (even if missing from extensions.json). Load order is
 * determined by dependency declarations and EXTENSION_LOAD_ORDER in consts.js.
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
 * Parse `export const dependencies = [...]` from an extension source file.
 * Returns an array of dependency names, or [] if none declared.
 */
function parseDependencies(absPath) {
  try {
    const src = fs.readFileSync(absPath, 'utf-8');
    const match = src.match(/export\s+const\s+dependencies\s*=\s*\[(.*?)\]/s);
    if (!match) return [];
    return [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map(m => m[1]);
  } catch {
    return [];
  }
}

/**
 * Resolve load order using dependency declarations.
 * Extensions with deps are topologically sorted; those without use priority order.
 * On cycle: logs a warning and falls back to priority order for stuck extensions.
 *
 * @param {string[]} names - all built-in extension names
 * @param {string} appDir - app root directory
 * @returns {string[]} sorted extension names
 */
function resolveDependencyOrder(names, appDir) {
  const extDir = path.join(appDir, 'frontend', 'js', 'extensions');

  // Parse dependencies for all extensions
  const deps = new Map();
  for (const name of names) {
    const absPath = path.join(extDir, name + '.js');
    deps.set(name, parseDependencies(absPath));
  }

  // Check if ANY extension declares dependencies
  const hasDeps = [...deps.values()].some(d => d.length > 0);
  if (!hasDeps) return sortByLoadOrder(names);

  // Topological sort (Kahn's algorithm)
  const nameSet = new Set(names);
  const resolved = [];
  const remaining = new Set(names);

  // Warn about missing deps, treat them as satisfied
  for (const [name, depList] of deps) {
    for (const dep of depList) {
      if (!nameSet.has(dep)) {
        console.warn(`[extensions-loader] "${name}" depends on "${dep}" which does not exist — ignoring`);
      }
    }
  }

  // Iteratively pull extensions whose deps are all resolved
  while (remaining.size > 0) {
    // Find all ready extensions (deps satisfied)
    const ready = [];
    for (const name of remaining) {
      const unmet = deps.get(name).filter(d => nameSet.has(d) && remaining.has(d));
      if (unmet.length === 0) ready.push(name);
    }

    if (ready.length === 0) {
      // Cycle detected — append remaining in priority order
      const stuck = sortByLoadOrder([...remaining]);
      console.warn(`[extensions-loader] Dependency cycle detected among: ${stuck.join(', ')}. Loading in priority order.`);
      resolved.push(...stuck);
      break;
    }

    // Sort ready extensions by priority (tie-break)
    const sorted = sortByLoadOrder(ready);
    for (const name of sorted) {
      resolved.push(name);
      remaining.delete(name);
    }
  }

  return resolved;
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

  // Sort built-ins using dependency resolution, then append user extras
  const sorted = resolveDependencyOrder([...allBuiltIn], appDir);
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
