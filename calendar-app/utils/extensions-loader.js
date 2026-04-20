/**
 * Extension URL resolution.
 *
 * Loading is dependency-driven: extensions.json specifies root extensions to
 * load (typically just "meta_base"), and the dependency resolver pulls in
 * everything they depend on recursively.
 *
 * Built-in extensions are discovered from frontend/js/extensions/ to build
 * a name→path index. Only extensions reachable from the roots are loaded.
 *
 * Entry formats in extensions.json:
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
 * Used as tie-breaker in dependency resolution.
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
 * Resolve which extensions to load by walking the dependency tree from roots.
 * Returns a topologically sorted list of extension names.
 *
 * @param {string[]} roots - extensions listed in extensions.json
 * @param {Set<string>} available - set of all discovered built-in names
 * @param {string} appDir - app root directory
 * @returns {string[]} sorted extension names to load
 */
function resolveFromRoots(roots, available, appDir) {
  const extDir = path.join(appDir, 'frontend', 'js', 'extensions');

  // Collect the full set of extensions to load (roots + all transitive deps)
  const toLoad = new Set();
  const deps = new Map();

  function collect(name) {
    if (toLoad.has(name)) return;
    if (!available.has(name)) {
      console.warn(`[extensions-loader] Extension "${name}" not found — skipping`);
      return;
    }
    toLoad.add(name);
    const absPath = path.join(extDir, name + '.js');
    const depList = parseDependencies(absPath);
    deps.set(name, depList);
    for (const dep of depList) {
      collect(dep);
    }
  }

  for (const root of roots) {
    if (available.has(root)) {
      collect(root);
    }
    // Non-built-in roots (user extensions) are handled separately
  }

  // Topological sort (Kahn's algorithm)
  const resolved = [];
  const remaining = new Set(toLoad);

  while (remaining.size > 0) {
    const ready = [];
    for (const name of remaining) {
      const unmet = (deps.get(name) || []).filter(d => remaining.has(d));
      if (unmet.length === 0) ready.push(name);
    }

    if (ready.length === 0) {
      // Cycle detected — append remaining in priority order
      const stuck = sortByLoadOrder([...remaining]);
      console.warn(`[extensions-loader] Dependency cycle among: ${stuck.join(', ')}. Loading in priority order.`);
      resolved.push(...stuck);
      break;
    }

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
 * @param {string} [userExtDir=''] — user extensions directory (from settings)
 * @returns {Array<{entry: string, url: string}>}
 */
export function getExtensionUrls(dataDir, appDir, userExtDir = '') {
  let entries = [];
  const extPath = path.join(dataDir, 'extensions.json');
  try {
    const raw = fs.readFileSync(extPath, 'utf-8');
    const parsed = JSON.parse(raw);
    entries = parsed.extensions ?? [];
  } catch (e) {
    console.warn('Could not read extensions.json:', e.message);
  }

  // Build index of available built-in extensions
  const available = new Set(discoverBuiltInExtensions(appDir));

  // Separate user entries (paths) from built-in names
  const isUserEntry = e => e.startsWith('./') || e.startsWith('../') || path.isAbsolute(e);
  const userExtras = entries.filter(isUserEntry);
  const builtInRoots = entries.filter(e => !isUserEntry(e));

  // Resolve built-in load set from roots via dependency tree
  const sorted = resolveFromRoots(builtInRoots, available, appDir);

  // Discover user extensions from the user extensions directory
  const userDirExtras = discoverUserExtensions(userExtDir, dataDir);

  // Append user extensions after built-ins
  const final = [...sorted, ...userExtras, ...userDirExtras];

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

/**
 * Discover .js files in the user extensions directory.
 * Returns absolute paths. Silently returns [] if directory doesn't exist.
 */
function discoverUserExtensions(userExtDir, dataDir) {
  if (!userExtDir) {
    // Default: <dataDir>/../extensions (sibling of data dir)
    userExtDir = path.join(path.dirname(dataDir), 'extensions');
  } else if (!path.isAbsolute(userExtDir)) {
    userExtDir = path.resolve(path.dirname(dataDir), userExtDir);
  }

  try {
    return fs.readdirSync(userExtDir)
      .filter(f => f.endsWith('.js'))
      .map(f => path.join(userExtDir, f));
  } catch {
    return [];
  }
}
